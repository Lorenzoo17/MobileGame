import type {
  ChallengeDto,
  ChallengeResultsDto,
  FerryMove,
  LeaderboardDto,
  SeasonChoice,
  TodayDto,
} from '../../shared/api.ts'
import { bestScore, checkRoute } from '../../shared/ferry.ts'
import { GAMES, gameForWeekday } from '../../shared/games.ts'
import type { Daos } from '../dao/index.ts'
import { transaction, type Database } from '../db/database.ts'
import { generateFerryMap } from '../games/ferryGenerator.ts'
import { AppError, notFound } from '../lib/errors.ts'
import { dayIn, seasonOf, weekdayOf } from '../lib/season.ts'
import type { Challenge } from '../models/challenge.ts'
import type { Group } from '../models/group.ts'
import { isClosed, rankDay, rankSeason } from './leaderboard.ts'
import { createMembership } from './membership.ts'

export function createPlayService(db: Database, daos: Daos) {
  const { groups, results, challenges } = daos
  const { requireMember } = createMembership(daos)

  const todayOf = (group: Group) => dayIn(group.timeZone, Date.now())

  /** La prima persona che apre la giornata fa nascere la sfida; da lì in poi è la stessa per tutti. */
  const challengeOn = (group: Group, day: string): Challenge => {
    const existing = challenges.find(group.id, day)
    if (existing) return existing
    if (day !== todayOf(group)) throw notFound('Non c’è nessuna sfida in questo giorno.')
    const challenge: Challenge = {
      groupId: group.id,
      day,
      gameId: gameForWeekday(weekdayOf(day)).id,
      data: generateFerryMap(),
      createdAt: Date.now(),
    }
    challenges.insert(challenge)
    return challenge
  }

  const seasonWith = (day: string, today: string): SeasonChoice | null =>
    (['current', 'previous'] as const).find((choice) => {
      const { startDate, endDate } = seasonOf(today, choice)
      return startDate <= day && day <= endDate
    }) ?? null

  return {
    today(groupId: string, userId: string): TodayDto {
      const group = requireMember(groupId, userId)
      const date = todayOf(group)
      const challenge = challengeOn(group, date)
      const played = results.listBetween(groupId, date, date)
      return {
        date,
        game: GAMES[challenge.gameId],
        playedIds: played.map((r) => r.userId),
        myScore: played.find((r) => r.userId === userId)?.score ?? null,
        previousDate: challenges.findLastPlayedDay(groupId, date),
      }
    },

    challenge(groupId: string, userId: string, day: string): ChallengeDto {
      const challenge = challengeOn(requireMember(groupId, userId), day)
      return { date: day, game: GAMES[challenge.gameId], map: challenge.data }
    },

    /** Un solo invio a testa. Dal telefono arriva la rotta, mai il punteggio: quello lo calcola il server. */
    submit(groupId: string, userId: string, day: string, move: FerryMove): ChallengeResultsDto {
      transaction(db, () => {
        const group = requireMember(groupId, userId)
        if (day !== todayOf(group)) {
          throw new AppError(409, 'CHALLENGE_CLOSED', 'Questa sfida è finita. Gioca quella di oggi.')
        }
        const challenge = challengeOn(group, day)
        if (results.listBetween(groupId, day, day).some((r) => r.userId === userId)) {
          throw new AppError(409, 'ALREADY_PLAYED', 'Hai già giocato la sfida di oggi.')
        }
        const check = checkRoute(challenge.data, move.route)
        if (!check.valid) throw new AppError(422, 'INVALID_MOVE', 'Questa rotta non arriva alla Boa con il carburante che hai.')
        results.insert({
          groupId,
          userId,
          day,
          gameId: challenge.gameId,
          score: check.passengers,
          tiebreak: challenge.data.fuel - check.fuelUsed,
          move,
          createdAt: Date.now(),
        })
      })
      return this.results(groupId, userId, day)
    },

    /** Le rotte degli altri si vedono solo dopo aver giocato, o a giornata finita. */
    results(groupId: string, userId: string, day: string): ChallengeResultsDto {
      const group = requireMember(groupId, userId)
      const challenge = challengeOn(group, day)
      const members = groups.listMembers(groupId)
      const played = results.listBetween(groupId, day, day)
      const playedIds = played.map((r) => r.userId)
      if (day === todayOf(group) && !playedIds.includes(userId)) {
        throw new AppError(403, 'PLAY_FIRST', 'Prima gioca la tua rotta, poi vedrai quelle degli altri.')
      }
      const closed = isClosed(day, todayOf(group), playedIds, members.map((m) => m.id))
      const players = new Map(members.map((m) => [m.id, m]))
      return {
        date: day,
        game: GAMES[challenge.gameId],
        map: challenge.data,
        closed,
        season: seasonWith(day, todayOf(group)),
        bestScore: closed ? bestScore(challenge.data) : null,
        entries: rankDay(played).flatMap(({ result, position, points }) => {
          const player = players.get(result.userId)
          return player
            ? [{ player, position, points: Math.round(points), score: result.score, route: result.move?.route ?? null }]
            : []
        }),
        waiting: members.filter((m) => !playedIds.includes(m.id)),
      }
    },

    leaderboard(groupId: string, userId: string, choice: SeasonChoice): LeaderboardDto {
      const group = requireMember(groupId, userId)
      const today = todayOf(group)
      const season = seasonOf(today, choice)
      const played = results.listBetween(group.id, season.startDate, season.endDate)
      const players = new Map(groups.listMembers(group.id).map((m) => [m.id, m]))
      const { challengesPlayed, standings } = rankSeason(played, [...players.keys()])
      const playedToday = played.filter((r) => r.day === today).map((r) => r.userId)
      const provisional = playedToday.length > 0 && !isClosed(today, today, playedToday, [...players.keys()])
      return {
        ...season,
        challengesPlayed,
        provisional,
        standings: standings.map(({ userId: id, ...rest }) => ({
          player: players.get(id)!,
          ...rest,
          waitingToday: provisional && !playedToday.includes(id),
        })),
      }
    },
  }
}

export type PlayService = ReturnType<typeof createPlayService>
