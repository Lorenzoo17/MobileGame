import type {
  ChallengeDto,
  ChallengeResultsDto,
  LeaderboardDto,
  MyAttemptsDto,
  ReactionEmoji,
  SeasonChoice,
  SeasonInfoDto,
  StandingDto,
  TodayDto,
  TrendDayDto,
} from '../../shared/api.ts'
import { clampAccuracy } from '../../shared/games.ts'
import { multiplierOf, seasonDates, seasonIdOf, weekOf } from '../../shared/season.ts'
import type { Context } from '../context.ts'
import { transaction } from '../db/database.ts'
import { AppError } from '../lib/errors.ts'
import { addDays, seasonOf, startOfDay } from '../lib/season.ts'
import type { Challenge } from '../models/challenge.ts'
import type { Group, Member } from '../models/group.ts'
import type { Result } from '../models/result.ts'
import { createClosing } from './closing.ts'
import { createDailyChallenge } from './dailyChallenge.ts'
import { isClosed, monthOf, rankDay, rankSeason } from './leaderboard.ts'
import { createMembership } from './membership.ts'
import { createRounds } from './rounds.ts'
import { createSeasonArchive } from './seasonArchive.ts'
import { createTurns } from './turns.ts'

export function createPlayService(ctx: Context) {
  const { db, daos, games, clock } = ctx
  const { groups, results, challenges, attempts, social } = daos
  const { requireMember } = createMembership(daos)
  const { finalSeason, finalSummary, closePending } = createSeasonArchive(ctx)
  const closeIfComplete = createClosing(ctx)

  const { todayOf, challengeOn } = createDailyChallenge(ctx)
  const rounds = createRounds(ctx)
  const turns = createTurns(ctx)
  /** Prima di mostrare punteggi e classifiche: le partite a tempo abbandonate diventano sfide perse. */
  const settle = (group: Group) => transaction(db, () => rounds.settle(group))

  const seasonInfo = (day: string): SeasonInfoDto => ({
    ...seasonDates(seasonIdOf(day)),
    week: weekOf(day),
    multiplier: multiplierOf(day),
  })

  const seasonWith = (day: string, today: string): SeasonChoice | null =>
    (['current', 'previous'] as const).find((choice) => {
      const { startDate, endDate } = seasonOf(today, choice)
      return startDate <= day && day <= endDate
    }) ?? null

  const playedBy = (groupId: string, userId: string, day: string) => results.listScores(groupId, day, day).some((r) => r.userId === userId)

  const calendarOf = (played: Result[], userId: string) =>
    [...Map.groupBy(played, (r) => r.day)]
      .map(([date, list]) => ({ date, players: list.length, mine: list.some((r) => r.userId === userId) }))
      .sort((a, b) => a.date.localeCompare(b.date))

  /** I tentativi di oggi di chi guarda. Senza turni ce n'è uno solo, ed è il risultato. */
  const attemptsOf = ({ groupId, day, gameId }: Challenge, userId: string, mine: Result | undefined): MyAttemptsDto => {
    const max = turns.maxFor(gameId)
    if (!turns.isTimed(gameId)) {
      const done = mine ? [{ number: 1, score: mine.score, accuracy: mine.accuracy, forfeit: mine.forfeit }] : []
      return { max, left: max - done.length, open: false, done }
    }
    const list = attempts.listOf(groupId, userId, day)
    const done = list.filter((a) => a.finishedAt !== null)
    return {
      max,
      left: Math.max(0, max - list.length),
      open: list.length > done.length,
      done: done.map((a) => ({ number: a.number, score: a.score ?? 0, accuracy: a.accuracy ?? 0, forfeit: a.forfeit })),
    }
  }

  /** I gettoni di ogni giorno, per i grafici della stagione. */
  const trendOf = (played: Result[], ids: ReadonlySet<string>): TrendDayDto[] =>
    [...Map.groupBy(played, (r) => r.day)]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, list]) => ({
        date,
        plays: rankDay(list).flatMap(({ result: { userId }, points }) =>
          ids.has(userId) ? [{ playerId: userId, points }] : [],
        ),
      }))

  return {
    today(groupId: string, userId: string): TodayDto {
      const group = requireMember(groupId, userId)
      const date = todayOf(group)
      settle(group)
      // Di solito le ha già salvate il server da solo; qui si ricontrolla il gruppo, per sicurezza.
      closePending(group)
      const challenge = challengeOn(group, date)
      const ranked = rankDay(results.listScores(groupId, date, date))
      const mine = ranked.find((r) => r.result.userId === userId)
      return {
        date,
        challengeId: challenge.id,
        game: games.infoOf(challenge.gameId),
        memberIds: groups.listMembers(groupId).map((m) => m.id),
        playedIds: ranked.map((r) => r.result.userId),
        closed: isClosed(challenge, date),
        closesAt: startOfDay(addDays(date, 1), group.timeZone),
        season: seasonInfo(date),
        mine: mine ? { score: mine.result.score, accuracy: mine.result.accuracy, points: mine.points, forfeit: mine.result.forfeit } : null,
        attempts: attemptsOf(challenge, userId, mine?.result),
        practice: !attempts.hasPracticed(groupId, userId, date, challenge.gameId),
        month: monthOf(group, userId, date, results, groups),
        previousDate: challenges.findLastPlayedDay(groupId, date),
      }
    },

    challenge(groupId: string, userId: string, day: string): ChallengeDto {
      const group = requireMember(groupId, userId)
      const { id, gameId, rulesVersion, data, closedAt } = challengeOn(group, day)
      const hidden = !!games.find(gameId)?.rounds && !isClosed({ day, closedAt }, todayOf(group)) && !playedBy(groupId, userId, day)
      return { id, date: day, game: games.infoOf(gameId), rulesVersion, data: hidden ? null : data }
    },

    rounds,

    /** La prova di oggi: una sola a testa. Si segna quando comincia, così ricaricare non ne regala un'altra. */
    startPractice(groupId: string, userId: string) {
      const group = requireMember(groupId, userId)
      const { day, gameId } = challengeOn(group, todayOf(group))
      if (!attempts.usePractice(groupId, userId, day, gameId, clock())) {
        throw new AppError(409, 'PRACTICE_USED', 'Hai già fatto la prova di oggi. Domani ce n’è un’altra.')
      }
    },

    /** Un solo invio a testa. Dal telefono arriva la mossa, mai il punteggio: quello lo calcola il server. */
    submit(groupId: string, userId: string, day: string, body: unknown): ChallengeResultsDto {
      transaction(db, () => {
        const group = requireMember(groupId, userId)
        if (day !== todayOf(group)) {
          throw new AppError(409, 'CHALLENGE_CLOSED', 'Questa sfida è finita. Gioca quella di oggi.')
        }
        const challenge = challengeOn(group, day)
        // Prima di tutto: se la risposta si era persa e il telefono riprova, deve sapere che è già arrivata.
        if (results.listBetween(groupId, day, day).some((r) => r.userId === userId)) {
          throw new AppError(409, 'ALREADY_PLAYED', 'Hai già giocato la sfida di oggi.')
        }
        if (challenge.closedAt !== null) {
          throw new AppError(409, 'CHALLENGE_CLOSED', 'La sfida di oggi è già chiusa.')
        }
        const game = games.get(challenge.gameId)
        if (game.rounds) throw new AppError(409, 'TIMED_GAME', 'Questo gioco si gioca un turno alla volta.')
        const move: unknown = game.moveSchema.parse(body)
        const outcome = game.evaluate(challenge.data, move)
        if (!outcome) throw new AppError(422, 'INVALID_MOVE', game.invalidMoveMessage)
        const accuracy = clampAccuracy(game.accuracy(challenge.data, outcome, move))
        results.insert({
          groupId,
          userId,
          day,
          gameId: game.id,
          ...outcome,
          accuracy,
          forfeit: false,
          attempt: 1,
          move,
          createdAt: clock(),
        })
        closeIfComplete(groupId, day)
      })
      return this.results(groupId, userId, day)
    },

    /** Le mosse degli altri si vedono solo dopo aver giocato, o a sfida chiusa. */
    results(groupId: string, userId: string, day: string): ChallengeResultsDto {
      const group = requireMember(groupId, userId)
      const today = todayOf(group)
      settle(group)
      const challenge = challengeOn(group, day)
      const played = results.listBetween(groupId, day, day)
      const playedIds = played.map((r) => r.userId)
      const closed = isClosed(challenge, today)
      // I punteggi si vedono sempre; le mosse degli altri solo dopo aver giocato la stessa partita, o sarebbero la soluzione.
      const timed = turns.isTimed(challenge.gameId)
      const finished = timed
        ? attempts.listOf(groupId, userId, day).flatMap((a) => (a.finishedAt === null ? [] : [a.number]))
        : playedIds.includes(userId)
          ? [1]
          : []
      const canSee = (attempt: number) => closed || finished.includes(attempt)
      // Anche chi nel frattempo è uscito: il confronto di quel giorno non cambia.
      const people = new Map(groups.listEveryone(groupId).map((m) => [m.id, m]))
      const reactions = social.listReactions(groupId, day)
      return {
        id: challenge.id,
        date: day,
        game: games.infoOf(challenge.gameId),
        rulesVersion: challenge.rulesVersion,
        // Nei giochi a tempo anche i dati restano nascosti: si scoprono un turno alla volta.
        data: timed && !canSee(1) ? null : challenge.data,
        closed,
        season: seasonWith(day, today),
        multiplier: multiplierOf(day),
        bestScore: challenge.bestScore,
        second: canSee(2) ? challenge.second : null,
        entries: rankDay(played).flatMap(({ result, position, beaten, points }) => {
          const player = people.get(result.userId)
          const { score, tiebreak, accuracy, attempt, move } = result
          const mine = reactions
            .filter((r) => r.toUser === result.userId && people.has(r.fromUser))
            .map((r) => ({ emoji: r.emoji as ReactionEmoji, fromId: r.fromUser }))
          const shown = result.userId === userId || canSee(attempt) ? move : null
          const { forfeit } = result
          return player
            ? [{ player, position, score, tiebreak, accuracy, beaten, points, forfeit, attempt, move: shown, reactions: mine }]
            : []
        }),
        waiting: closed ? [] : groups.listMembers(groupId).filter((m) => !playedIds.includes(m.id)),
      }
    },

    leaderboard(groupId: string, userId: string, choice: SeasonChoice): LeaderboardDto {
      const group = requireMember(groupId, userId)
      const today = todayOf(group)
      settle(group)
      const season = seasonOf(today, choice)
      const played = results.listScores(group.id, season.startDate, season.endDate)
      const challengesPlayed = new Set(played.map((r) => r.day)).size

      const days = calendarOf(played, userId)

      const saved = finalSeason(group, season)
      if (saved) {
        const standings = saved.map((s): StandingDto => ({ ...s, waitingToday: false }))
        const summary = finalSummary(group, season)
        return {
          ...season,
          today,
          days,
          summary,
          final: true,
          challengesPlayed,
          provisional: false,
          standings,
          trend: trendOf(played, new Set(saved.map((s) => s.player.id))),
        }
      }

      // Stagione in corso: chi è uscito non compare, ma le sue partite contano per chi l'ha battuto.
      const members: Member[] = groups.listMembers(group.id)
      const players = new Map(members.map((m) => [m.id, m]))
      const { standings } = rankSeason(played, [...players.keys()])
      const todayChallenge = choice === 'current' ? challenges.find(group.id, today) : null
      const playedToday = played.filter((r) => r.day === today).map((r) => r.userId)
      const provisional = !!todayChallenge && playedToday.length > 0 && !isClosed(todayChallenge, today)
      const visible = standings.filter((s) => players.has(s.userId))
      return {
        ...season,
        today,
        days,
        summary: null,
        final: false,
        challengesPlayed,
        provisional,
        standings: visible.map(({ userId: id, points, daysPlayed }) => ({
          player: players.get(id)!,
          // Le posizioni si ricontano fra chi si vede, così non restano buchi.
          position: 1 + visible.filter((other) => other.points > points).length,
          points,
          daysPlayed,
          waitingToday: provisional && !playedToday.includes(id),
        })),
        trend: trendOf(played, new Set(players.keys())),
      }
    },
  }
}

export type PlayService = ReturnType<typeof createPlayService>
