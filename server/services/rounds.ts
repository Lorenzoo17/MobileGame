import { z } from 'zod'
import { MAX_ATTEMPTS, type AttemptDto } from '../../shared/api.ts'
import { clampAccuracy } from '../../shared/games.ts'
import type { Context } from '../context.ts'
import { transaction } from '../db/database.ts'
import type { AnyGame } from '../games/types.ts'
import { AppError } from '../lib/errors.ts'
import { dayIn } from '../lib/season.ts'
import type { Attempt } from '../models/attempt.ts'
import type { Challenge } from '../models/challenge.ts'
import type { Group } from '../models/group.ts'
import type { Result } from '../models/result.ts'
import { createClosing } from './closing.ts'
import { createDailyChallenge, matchOf } from './dailyChallenge.ts'
import { isBetter } from './leaderboard.ts'
import { createMembership } from './membership.ts'

/** Il ritardo concesso alla rete: allo zero il telefono manda la mossa che ha, e deve fare in tempo ad arrivare. */
export const ROUND_GRACE_MS = 5_000

const moveBody = z.object({ move: z.unknown() })
/** Quale tentativo si vuole cominciare: così una richiesta ripetuta non ne consuma un altro. */
const nextBody = z.object({ number: z.number().int().min(1).max(MAX_ATTEMPTS).optional() })

/**
 * Le partite a turni con il tempo. Il giocatore scopre un turno alla volta, il tempo lo conta il server
 * e ogni turno si salva appena finisce. Chi lascia scadere un turno senza mandare niente (è uscito)
 * o non finisce entro la giornata perde il tentativo, che vale zero punti. In una giornata i tentativi sono
 * MAX_ATTEMPTS, ognuno con la sua partita (uguale per tutto il gruppo): in classifica va il migliore.
 */
export function createRounds(ctx: Context) {
  const { db, daos, games, clock } = ctx
  const { attempts, results, challenges, groups } = daos
  const { requireMember } = createMembership(daos)
  const closeIfComplete = createClosing(ctx)
  const { challengeOn, withMatch } = createDailyChallenge(ctx)

  const timed = (challenge: Challenge, number: number) => {
    const game: AnyGame = games.get(challenge.gameId)
    if (!game.rounds) throw new AppError(409, 'NOT_TIMED', 'Questo gioco non si gioca a turni.')
    const { data } = matchOf(challenge, number)
    return { game, rounds: game.rounds, data, limits: game.rounds.limitsMs(data) }
  }

  const resultOf = (a: Pick<Attempt, 'groupId' | 'userId' | 'day'>) =>
    results.listScores(a.groupId, a.day, a.day).find((r) => r.userId === a.userId) ?? null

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

  /** Chiude il tentativo, completo oppure perso a zero punti, e tiene come risultato il migliore della giornata. */
  const finish = (challenge: Challenge, a: Attempt, forfeit: boolean) => {
    const { game, rounds, data, limits } = timed(challenge, a.number)
    const move = rounds.assemble(limits.map((_, i) => (a.rounds[i]?.done ? a.rounds[i].move : null)))
    const outcome = forfeit ? { score: 0, tiebreak: 0 } : game.evaluate(data, move)
    // Ogni turno è stato controllato quando è arrivato: qui la mossa è per forza valida.
    if (!outcome) throw new Error(`Partita a turni non valida: ${game.id}`)
    const accuracy = forfeit ? 0 : clampAccuracy(game.accuracy(data, outcome, move))
    const { groupId, userId, day, number } = a
    const now = clock()
    attempts.finish(a, { score: outcome.score, accuracy, forfeit }, now)
    const result: Result = { groupId, userId, day, gameId: game.id, ...outcome, accuracy, forfeit, attempt: number, move, createdAt: now }
    const before = resultOf(a)
    if (!before) results.insert(result)
    else if (isBetter(result, before)) results.replace(result)
    closeIfComplete(groupId, day)
  }

  /** Chiude le partite abbandonate di un gruppo, di qualunque giorno. */
  const settle = (group: Group) => {
    const today = dayIn(group.timeZone, clock())
    for (const a of attempts.listOpen(group.id)) {
      const challenge = challenges.find(a.groupId, a.day)
      // Le partite di un gioco tolto dal catalogo restano come sono: non c’è più chi sappia chiuderle.
      if (!challenge || !games.find(challenge.gameId)) continue
      if (abandoned(a, timed(challenge, a.number).limits, today)) finish(challenge, a, true)
    }
  }

  const stateOf = (challenge: Challenge, userId: string): AttemptDto => {
    const a = attempts.listOf(challenge.groupId, userId, challenge.day).at(-1)
    const number = a?.number ?? 1
    const { rounds, data, limits } = timed(challenge, number)
    const list = a?.rounds ?? []
    const open = a ? openRound(a) : null
    const finished = !!a && a.finishedAt !== null
    return {
      number,
      left: MAX_ATTEMPTS - (a ? number : 0),
      total: limits.length,
      done: list
        .filter((r) => r.done)
        .map((r, i) => ({
          view: rounds.view(data, i),
          move: r.move,
        })),
      current:
        open === null || finished
          ? null
          : {
              view: rounds.view(data, open),
              limitMs: limits[open]!,
              remainingMs: Math.max(0, list[open]!.startedAt + limits[open]! - clock()),
            },
      finished,
      forfeit: a?.forfeit ?? false,
    }
  }

  /** Il controllo comune: è la sfida di oggi, a tempo, e la persona è nel gruppo. */
  const playable = (groupId: string, userId: string, day: string) => {
    const group = requireMember(groupId, userId)
    if (day !== dayIn(group.timeZone, clock())) {
      throw new AppError(409, 'CHALLENGE_CLOSED', 'Questa sfida è finita. Gioca quella di oggi.')
    }
    const challenge = challengeOn(group, day)
    timed(challenge, 1)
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

    /**
     * Comincia il turno dopo (o il primo). Se ce n'è già uno in corso, restituisce quello.
     * Un altro tentativo comincia solo chiedendolo con il suo numero, quando quello di prima è finito.
     */
    next(groupId: string, userId: string, day: string, body?: unknown): AttemptDto {
      return transaction(db, () => {
        const { number = 1 } = nextBody.parse(body ?? {})
        const playing = playable(groupId, userId, day)
        settle(playing.group)
        const last = attempts.listOf(groupId, userId, day).at(-1)
        const open = last && last.finishedAt === null
        if (!open && number !== (last?.number ?? 0) + 1) return stateOf(playing.challenge, userId)
        const challenge = withMatch(playing.challenge, open ? last.number : number)
        const a = open ? last : attempts.insert(groupId, userId, day, number, clock())
        const { limits } = timed(challenge, a.number)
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
        const a = attempts.listOf(groupId, userId, day).at(-1)
        if (a && a.finishedAt !== null) return stateOf(challenge, userId)
        if (!a) throw new AppError(409, 'NO_ROUND', 'Non c’è nessun turno in corso.')
        const i = openRound(a)
        // Una mossa ripetuta (la risposta si era persa e il telefono riprova) non cambia niente.
        if (i === null) return stateOf(challenge, userId)
        const { game, rounds, data, limits } = timed(challenge, a.number)
        const move: unknown = rounds.roundSchema.parse(moveBody.parse(body).move)
        // Quanto è passato dall'inizio del turno, per i giochi di riflessi: un tocco non può venire dal futuro.
        const elapsedMs = clock() - a.rounds[i]!.startedAt
        if (move !== null && !rounds.acceptRound(data, i, move, elapsedMs)) {
          throw new AppError(422, 'INVALID_MOVE', game.invalidMoveMessage)
        }
        // Nei giochi dove conta il tempo, vale quello del server: il telefono non può dire di aver fatto prima.
        const stored = move !== null && rounds.stamp ? rounds.stamp(data, i, move, elapsedMs) : move
        a.rounds[i] = { ...a.rounds[i]!, done: true, move: stored }
        attempts.saveRounds(a)
        // Dopo l'ultimo turno, o nei giochi senza fine al primo errore, la partita si chiude.
        if (i === limits.length - 1 || rounds.over?.(data, i, stored)) finish(challenge, a, false)
        return stateOf(challenge, userId)
      })
    },
  }
}

export type Rounds = ReturnType<typeof createRounds>
