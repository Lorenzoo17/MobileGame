import { z } from 'zod'
import type { AttemptDto } from '../../shared/api.ts'
import { clampAccuracy } from '../../shared/games.ts'
import type { Context } from '../context.ts'
import { transaction } from '../db/database.ts'
import type { AnyGame } from '../games/types.ts'
import { AppError } from '../lib/errors.ts'
import { dayIn } from '../lib/season.ts'
import type { Attempt } from '../models/attempt.ts'
import type { Challenge } from '../models/challenge.ts'
import type { Group } from '../models/group.ts'
import { createClosing } from './closing.ts'
import { createMembership } from './membership.ts'

/** Il ritardo concesso alla rete: allo zero il telefono manda la mossa che ha, e deve fare in tempo ad arrivare. */
export const ROUND_GRACE_MS = 5_000

const moveBody = z.object({ move: z.unknown() })

/**
 * Le partite a turni con il tempo. Il giocatore scopre un turno alla volta, il tempo lo conta il server
 * e ogni turno si salva appena finisce. Chi lascia scadere un turno senza mandare niente (è uscito)
 * o non finisce entro la giornata perde la sfida: resta un risultato che vale zero punti.
 */
export function createRounds(ctx: Context, challengeOn: (group: Group, day: string) => Challenge) {
  const { db, daos, games, clock } = ctx
  const { attempts, results, challenges, groups } = daos
  const { requireMember } = createMembership(daos)
  const closeIfComplete = createClosing(ctx)

  const timed = (challenge: Challenge) => {
    const game: AnyGame = games.get(challenge.gameId)
    if (!game.rounds) throw new AppError(409, 'NOT_TIMED', 'Questo gioco non si gioca a turni.')
    return {
      game,
      rounds: game.rounds,
      limits: game.rounds.limitsMs(challenge.data),
    }
  }

  const resultOf = (a: Pick<Attempt, 'groupId' | 'userId' | 'day'>) =>
    results.listBetween(a.groupId, a.day, a.day).find((r) => r.userId === a.userId) ?? null

  /** Il turno iniziato e non ancora finito, se c'è. */
  const openRound = (a: Attempt) => {
    const i = a.rounds.length - 1
    return i >= 0 && !a.rounds[i]!.done ? i : null
  }

  /** La partita è persa: la giornata è finita, o il turno in corso è scaduto senza che arrivasse niente. */
  const abandoned = (a: Attempt, limits: number[], today: string) => {
    if (a.day < today) return true
    const i = openRound(a)
    return i !== null && clock() > a.rounds[i]!.startedAt + limits[i]! + ROUND_GRACE_MS
  }

  /** Scrive il risultato: la partita completa oppure, se abbandonata, la sfida persa a zero punti. */
  const finish = (challenge: Challenge, a: Attempt, forfeit: boolean) => {
    const { game, rounds, limits } = timed(challenge)
    const move = rounds.assemble(limits.map((_, i) => (a.rounds[i]?.done ? a.rounds[i].move : null)))
    const outcome = forfeit ? { score: 0, tiebreak: 0 } : game.evaluate(challenge.data, move)
    // Ogni turno è stato controllato quando è arrivato: qui la mossa è per forza valida.
    if (!outcome) throw new Error(`Partita a turni non valida: ${game.id}`)
    const accuracy = forfeit ? 0 : clampAccuracy(game.accuracy(challenge.data, outcome, move))
    const { groupId, userId, day } = a
    results.insert({
      groupId,
      userId,
      day,
      gameId: game.id,
      ...outcome,
      accuracy,
      forfeit,
      move,
      createdAt: clock(),
    })
    closeIfComplete(groupId, day)
  }

  /** Chiude le partite abbandonate di un gruppo, di qualunque giorno. */
  const settle = (group: Group) => {
    const today = dayIn(group.timeZone, clock())
    for (const a of attempts.listOpen(group.id)) {
      const challenge = challenges.find(a.groupId, a.day)
      // Le partite di un gioco tolto dal catalogo restano come sono: non c’è più chi sappia chiuderle.
      if (!challenge || !games.find(challenge.gameId)) continue
      if (abandoned(a, timed(challenge).limits, today)) finish(challenge, a, true)
    }
  }

  const stateOf = (challenge: Challenge, userId: string): AttemptDto => {
    const { rounds, limits } = timed(challenge)
    const a = attempts.find(challenge.groupId, userId, challenge.day)
    const result = resultOf({
      groupId: challenge.groupId,
      userId,
      day: challenge.day,
    })
    const list = a?.rounds ?? []
    const open = a ? openRound(a) : null
    return {
      total: limits.length,
      done: list
        .filter((r) => r.done)
        .map((r, i) => ({
          view: rounds.view(challenge.data, i),
          move: r.move,
        })),
      current:
        open === null || result
          ? null
          : {
              view: rounds.view(challenge.data, open),
              limitMs: limits[open]!,
              remainingMs: Math.max(0, list[open]!.startedAt + limits[open]! - clock()),
            },
      finished: result !== null,
      forfeit: result?.forfeit ?? false,
    }
  }

  /** Il controllo comune: è la sfida di oggi, a tempo, e la persona non l'ha già finita. */
  const playable = (groupId: string, userId: string, day: string) => {
    const group = requireMember(groupId, userId)
    if (day !== dayIn(group.timeZone, clock())) {
      throw new AppError(409, 'CHALLENGE_CLOSED', 'Questa sfida è finita. Gioca quella di oggi.')
    }
    const challenge = challengeOn(group, day)
    timed(challenge)
    return { group, challenge }
  }

  return {
    settle,

    /** Per il controllo periodico del server: le partite abbandonate di tutti i gruppi. */
    settleAll() {
      const ids = new Set(attempts.listOpen().map((a) => a.groupId))
      for (const id of ids) {
        const group = groups.findById(id)
        if (group) transaction(db, () => settle(group))
      }
    },

    state(groupId: string, userId: string, day: string): AttemptDto {
      const group = requireMember(groupId, userId)
      transaction(db, () => settle(group))
      return stateOf(challengeOn(group, day), userId)
    },

    /** Comincia il turno dopo (o il primo). Se ce n'è già uno in corso, restituisce quello. */
    next(groupId: string, userId: string, day: string): AttemptDto {
      return transaction(db, () => {
        const { group, challenge } = playable(groupId, userId, day)
        settle(group)
        if (resultOf({ groupId, userId, day })) return stateOf(challenge, userId)
        const existing = attempts.find(groupId, userId, day)
        if (!existing && challenge.closedAt !== null) {
          throw new AppError(409, 'CHALLENGE_CLOSED', 'La sfida di oggi è già chiusa.')
        }
        const a = existing ?? attempts.insertOrFind(groupId, userId, day, clock())
        const { limits } = timed(challenge)
        if (openRound(a) === null && a.rounds.length < limits.length) {
          a.rounds.push({ startedAt: clock(), done: false, move: null })
          attempts.saveRounds(a)
        }
        return stateOf(challenge, userId)
      })
    },

    /** La mossa del turno in corso. Dopo l'ultimo turno (o al primo errore, nei giochi senza fine) la partita si chiude da sola. */
    move(groupId: string, userId: string, day: string, body: unknown): AttemptDto {
      return transaction(db, () => {
        const { group, challenge } = playable(groupId, userId, day)
        settle(group)
        if (resultOf({ groupId, userId, day })) return stateOf(challenge, userId)
        const a = attempts.find(groupId, userId, day)
        if (!a) throw new AppError(409, 'NO_ROUND', 'Non c’è nessun turno in corso.')
        const i = openRound(a)
        // Una mossa ripetuta (la risposta si era persa e il telefono riprova) non cambia niente.
        if (i === null) return stateOf(challenge, userId)
        const { game, rounds, limits } = timed(challenge)
        const move: unknown = rounds.roundSchema.parse(moveBody.parse(body).move)
        // Quanto è passato dall'inizio del turno, per i giochi di riflessi: un tocco non può venire dal futuro.
        const elapsedMs = clock() - a.rounds[i]!.startedAt
        if (move !== null && !rounds.acceptRound(challenge.data, i, move, elapsedMs)) {
          throw new AppError(422, 'INVALID_MOVE', game.invalidMoveMessage)
        }
        // Nei giochi dove conta il tempo, vale quello del server: il telefono non può dire di aver fatto prima.
        const stored = move !== null && rounds.stamp ? rounds.stamp(challenge.data, i, move, elapsedMs) : move
        a.rounds[i] = { ...a.rounds[i]!, done: true, move: stored }
        attempts.saveRounds(a)
        // Dopo l'ultimo turno, o nei giochi senza fine al primo errore, la partita si chiude.
        if (i === limits.length - 1 || rounds.over?.(challenge.data, i, stored)) finish(challenge, a, false)
        return stateOf(challenge, userId)
      })
    },
  }
}

export type Rounds = ReturnType<typeof createRounds>
