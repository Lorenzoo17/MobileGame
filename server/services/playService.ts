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
import { accuracyOf, GAMES } from '../../shared/games.ts'
import { multiplierOf, previousSeasonId, seasonDates, seasonIdOf, weekOf, type SeasonDates } from '../../shared/season.ts'
import type { Daos } from '../dao/index.ts'
import type { SeasonStanding } from '../dao/seasonDao.ts'
import { transaction, type Database } from '../db/database.ts'
import { gameForDay, gameModule } from '../games/registry.ts'
import { AppError, notFound } from '../lib/errors.ts'
import { addDays, dayIn, seasonOf, startOfDay } from '../lib/season.ts'
import type { Challenge } from '../models/challenge.ts'
import type { Group, Member } from '../models/group.ts'
import type { ScoredResult } from '../models/result.ts'
import { createClosing } from './closing.ts'
import { isClosed, rankDay, rankSeason } from './leaderboard.ts'
import { createMembership } from './membership.ts'

export function createPlayService(db: Database, daos: Daos) {
  const { groups, results, challenges, seasons, social } = daos
  const { requireMember } = createMembership(daos)
  const closeIfComplete = createClosing(daos)

  const todayOf = (group: Group) => dayIn(group.timeZone, Date.now())

  /** La prima persona che apre la giornata fa nascere la sfida; da lì in poi è la stessa per tutti. */
  const challengeOn = (group: Group, day: string): Challenge => {
    const existing = challenges.find(group.id, day)
    if (existing) return existing
    if (day !== todayOf(group)) throw notFound('Non c’è nessuna sfida in questo giorno.')
    const game = gameModule(gameForDay(day))
    return challenges.insertOrFind({
      id: randomUUID(),
      groupId: group.id,
      day,
      gameId: game.id,
      rulesVersion: game.rulesVersion,
      data: game.generate(),
      createdAt: Date.now(),
      closedAt: null,
    })
  }

  /** I risultati con la loro precisione, calcolata sul massimo della sfida di quel giorno. */
  const scoredBetween = (groupId: string, startDay: string, endDay: string): ScoredResult[] => {
    const best = new Map(
      challenges.listBetween(groupId, startDay, endDay).map((c) => [c.day, gameModule(c.gameId).best(c.data) as number]),
    )
    return results
      .listBetween(groupId, startDay, endDay)
      .map((result) => ({ ...result, accuracy: accuracyOf(result.score, best.get(result.day) ?? 0) }))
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

  /**
   * A stagione finita la classifica si salva una volta per tutte, con nomi e avatar di allora:
   * chi esce dopo, o cambia nome, non cambia il podio. Contano tutti quelli che hanno giocato.
   * Restituisce null se la stagione non è finita o se nessuno ha giocato.
   */
  const finalSeason = (group: Group, season: SeasonDates): SeasonStanding[] | null => {
    const saved = seasons.list(group.id, season.id)
    if (saved.length > 0) return saved
    if (season.endDate >= todayOf(group)) return null
    const played = scoredBetween(group.id, season.startDate, season.endDate)
    if (played.length === 0) return null
    return transaction(db, () => {
      const again = seasons.list(group.id, season.id)
      if (again.length > 0) return again
      const people = new Map(groups.listEveryone(group.id).map((m) => [m.id, m]))
      const standings = rankSeason(played).standings.flatMap(({ userId, ...rest }) => {
        const player = people.get(userId)
        return player ? [{ player, ...rest }] : []
      })
      seasons.save(group.id, season.id, standings, Date.now())
      return seasons.list(group.id, season.id)
    })
  }

  return {
    today(groupId: string, userId: string): TodayDto {
      const group = requireMember(groupId, userId)
      const date = todayOf(group)
      // Il primo che passa nel nuovo mese salva la classifica di quello vecchio.
      finalSeason(group, seasonDates(previousSeasonId(seasonIdOf(date))))
      const challenge = challengeOn(group, date)
      const ranked = rankDay(scoredBetween(groupId, date, date))
      const mine = ranked.find((r) => r.result.userId === userId)
      return {
        date,
        challengeId: challenge.id,
        game: GAMES[challenge.gameId],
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
      return { id, date: day, game: GAMES[gameId], rulesVersion, data }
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
        const game = gameModule(challenge.gameId)
        const move: unknown = game.moveSchema.parse(body)
        const outcome = game.evaluate(challenge.data, move)
        if (!outcome) throw new AppError(422, 'INVALID_MOVE', game.invalidMoveMessage)
        results.insert({ groupId, userId, day, gameId: game.id, ...outcome, move, createdAt: Date.now() })
        closeIfComplete(groupId, day)
      })
      return this.results(groupId, userId, day)
    },

    /** Le mosse degli altri si vedono solo dopo aver giocato, o a sfida chiusa. */
    results(groupId: string, userId: string, day: string): ChallengeResultsDto {
      const group = requireMember(groupId, userId)
      const today = todayOf(group)
      const challenge = challengeOn(group, day)
      const played = scoredBetween(groupId, day, day)
      const playedIds = played.map((r) => r.userId)
      const closed = isClosed(challenge, today)
      if (!closed && !playedIds.includes(userId)) {
        throw new AppError(403, 'PLAY_FIRST', 'Prima gioca la tua partita, poi vedrai quelle degli altri.')
      }
      // Anche chi nel frattempo è uscito: il confronto di quel giorno non cambia.
      const people = new Map(groups.listEveryone(groupId).map((m) => [m.id, m]))
      const reactions = social.listReactions(groupId, day)
      return {
        id: challenge.id,
        date: day,
        game: GAMES[challenge.gameId],
        rulesVersion: challenge.rulesVersion,
        data: challenge.data,
        closed,
        season: seasonWith(day, today),
        multiplier: multiplierOf(day),
        bestScore: gameModule(challenge.gameId).best(challenge.data),
        entries: rankDay(played).flatMap(({ result, position, beaten, points }) => {
          const player = people.get(result.userId)
          const { score, tiebreak, accuracy, move } = result
          const mine = reactions
            .filter((r) => r.toUser === result.userId && people.has(r.fromUser))
            .map((r) => ({ emoji: r.emoji as ReactionEmoji, fromId: r.fromUser }))
          return player ? [{ player, position, score, tiebreak, accuracy, beaten, points, move, reactions: mine }] : []
        }),
        waiting: closed ? [] : groups.listMembers(groupId).filter((m) => !playedIds.includes(m.id)),
      }
    },

    leaderboard(groupId: string, userId: string, choice: SeasonChoice): LeaderboardDto {
      const group = requireMember(groupId, userId)
      const today = todayOf(group)
      const season = seasonOf(today, choice)
      const played = scoredBetween(group.id, season.startDate, season.endDate)
      const challengesPlayed = new Set(played.map((r) => r.day)).size

      const saved = finalSeason(group, season)
      if (saved) {
        const standings = saved.map((s): StandingDto => ({ ...s, waitingToday: false }))
        return { ...season, final: true, challengesPlayed, provisional: false, standings }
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
