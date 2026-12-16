import { randomUUID } from 'node:crypto'
import type {
  ChallengeDto,
  ChallengeResultsDto,
  LeaderboardDto,
  ReactionEmoji,
  SeasonChoice,
  SeasonInfoDto,
  StandingDto,
  TodayDto,
} from '../../shared/api.ts'
import { clampAccuracy } from '../../shared/games.ts'
import { multiplierOf, seasonDates, seasonIdOf, weekOf } from '../../shared/season.ts'
import type { Context } from '../context.ts'
import { transaction } from '../db/database.ts'
import { AppError, notFound } from '../lib/errors.ts'
import { addDays, dayIn, seasonOf, startOfDay } from '../lib/season.ts'
import type { Challenge } from '../models/challenge.ts'
import type { Group, Member } from '../models/group.ts'
import type { Result } from '../models/result.ts'
import { createClosing } from './closing.ts'
import { isClosed, rankDay, rankSeason } from './leaderboard.ts'
import { createMembership } from './membership.ts'
import { createSeasonArchive } from './seasonArchive.ts'

export function createPlayService(ctx: Context) {
  const { db, daos, games, clock } = ctx
  const { groups, results, challenges, social } = daos
  const { requireMember } = createMembership(daos)
  const { finalSeason, finalSummary, closePending } = createSeasonArchive(ctx)
  const closeIfComplete = createClosing(ctx)

  const todayOf = (group: Group) => dayIn(group.timeZone, clock())

  /** La prima persona che apre la giornata fa nascere la sfida; da lì in poi è la stessa per tutti. */
  const challengeOn = (group: Group, day: string): Challenge => {
    const existing = challenges.find(group.id, day)
    if (existing) return existing
    if (day !== todayOf(group)) throw notFound('Non c’è nessuna sfida in questo giorno.')
    const game = games.forDay(day)
    const data = game.generate()
    return challenges.insertOrFind({
      id: randomUUID(),
      groupId: group.id,
      day,
      gameId: game.id,
      rulesVersion: game.rulesVersion,
      data,
      bestScore: game.best?.(data) ?? null,
      createdAt: clock(),
      closedAt: null,
    })
  }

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

  const calendarOf = (played: Result[], userId: string) =>
    [...Map.groupBy(played, (r) => r.day)]
      .map(([date, list]) => ({ date, players: list.length, mine: list.some((r) => r.userId === userId) }))
      .sort((a, b) => a.date.localeCompare(b.date))

  return {
    today(groupId: string, userId: string): TodayDto {
      const group = requireMember(groupId, userId)
      const date = todayOf(group)
      // Di solito le ha già salvate il server da solo; qui si ricontrolla il gruppo, per sicurezza.
      closePending(group)
      const challenge = challengeOn(group, date)
      const ranked = rankDay(results.listBetween(groupId, date, date))
      const mine = ranked.find((r) => r.result.userId === userId)
      return {
        date,
        challengeId: challenge.id,
        game: games.get(challenge.gameId).info,
        memberIds: groups.listMembers(groupId).map((m) => m.id),
        playedIds: ranked.map((r) => r.result.userId),
        closed: isClosed(challenge, date),
        closesAt: startOfDay(addDays(date, 1), group.timeZone),
        season: seasonInfo(date),
        mine: mine ? { score: mine.result.score, accuracy: mine.result.accuracy, points: mine.points } : null,
        previousDate: challenges.findLastPlayedDay(groupId, date),
      }
    },

    challenge(groupId: string, userId: string, day: string): ChallengeDto {
      const { id, gameId, rulesVersion, data } = challengeOn(requireMember(groupId, userId), day)
      return { id, date: day, game: games.get(gameId).info, rulesVersion, data }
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
          throw new AppError(409, 'CHALLENGE_CLOSED', 'Oggi hanno già giocato tutti prima del tuo arrivo: giochi da domani.')
        }
        const game = games.get(challenge.gameId)
        const move: unknown = game.moveSchema.parse(body)
        const outcome = game.evaluate(challenge.data, move)
        if (!outcome) throw new AppError(422, 'INVALID_MOVE', game.invalidMoveMessage)
        const accuracy = clampAccuracy(game.accuracy(challenge.data, outcome, move))
        results.insert({ groupId, userId, day, gameId: game.id, ...outcome, accuracy, move, createdAt: clock() })
        closeIfComplete(groupId, day)
      })
      return this.results(groupId, userId, day)
    },

    /** Le mosse degli altri si vedono solo dopo aver giocato, o a sfida chiusa. */
    results(groupId: string, userId: string, day: string): ChallengeResultsDto {
      const group = requireMember(groupId, userId)
      const today = todayOf(group)
      const challenge = challengeOn(group, day)
      const played = results.listBetween(groupId, day, day)
      const playedIds = played.map((r) => r.userId)
      const closed = isClosed(challenge, today)
      // I punteggi si vedono sempre; le mosse degli altri solo dopo aver giocato, o sarebbero la soluzione.
      const hideMoves = !closed && !playedIds.includes(userId)
      // Anche chi nel frattempo è uscito: il confronto di quel giorno non cambia.
      const people = new Map(groups.listEveryone(groupId).map((m) => [m.id, m]))
      const reactions = social.listReactions(groupId, day)
      return {
        id: challenge.id,
        date: day,
        game: games.get(challenge.gameId).info,
        rulesVersion: challenge.rulesVersion,
        data: challenge.data,
        closed,
        season: seasonWith(day, today),
        multiplier: multiplierOf(day),
        bestScore: challenge.bestScore,
        entries: rankDay(played).flatMap(({ result, position, beaten, points }) => {
          const player = people.get(result.userId)
          const { score, tiebreak, accuracy, move } = result
          const mine = reactions
            .filter((r) => r.toUser === result.userId && people.has(r.fromUser))
            .map((r) => ({ emoji: r.emoji as ReactionEmoji, fromId: r.fromUser }))
          const shown = hideMoves && result.userId !== userId ? null : move
          return player ? [{ player, position, score, tiebreak, accuracy, beaten, points, move: shown, reactions: mine }] : []
        }),
        waiting: closed ? [] : groups.listMembers(groupId).filter((m) => !playedIds.includes(m.id)),
      }
    },

    leaderboard(groupId: string, userId: string, choice: SeasonChoice): LeaderboardDto {
      const group = requireMember(groupId, userId)
      const today = todayOf(group)
      const season = seasonOf(today, choice)
      const played = results.listBetween(group.id, season.startDate, season.endDate)
      const challengesPlayed = new Set(played.map((r) => r.day)).size

      const days = calendarOf(played, userId)

      const saved = finalSeason(group, season)
      if (saved) {
        const standings = saved.map((s): StandingDto => ({ ...s, waitingToday: false }))
        const summary = finalSummary(group, season)
        return { ...season, today, days, summary, final: true, challengesPlayed, provisional: false, standings }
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
      }
    },
  }
}

export type PlayService = ReturnType<typeof createPlayService>
