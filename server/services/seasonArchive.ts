import { accuracyOf } from '../../shared/games.ts'
import { seasonDates, seasonIdOf, type SeasonDates } from '../../shared/season.ts'
import type { Daos } from '../dao/index.ts'
import type { SeasonStanding, SeasonSummary } from '../dao/seasonDao.ts'
import { transaction, type Database } from '../db/database.ts'
import { gameModule } from '../games/registry.ts'
import { dayIn } from '../lib/season.ts'
import type { Group } from '../models/group.ts'
import type { ScoredResult } from '../models/result.ts'
import { rankSeason } from './leaderboard.ts'

/** Ogni quanto il server controlla se qualche stagione è finita e va salvata. */
export const ARCHIVE_MS = 3_600_000

/**
 * Le stagioni finite: classifica e riepilogo si salvano una volta per tutte, con nomi e avatar di allora.
 * Non dipende da chi apre l'app: il server controlla da solo tutti i gruppi (closeAllPending), anche quelli
 * che nessuno ha aperto per mesi, e ogni gruppo si ricontrolla quando qualcuno lo apre (closePending).
 */
export function createSeasonArchive(db: Database, daos: Daos) {
  const { groups, results, challenges, seasons } = daos

  /** I risultati con la loro precisione, calcolata sul massimo della sfida di quel giorno. */
  const scoredBetween = (groupId: string, startDay: string, endDay: string): ScoredResult[] => {
    const best = new Map(
      challenges
        .listBetween(groupId, startDay, endDay)
        .map((c) => [c.day, c.bestScore ?? (gameModule(c.gameId).best(c.data) as number)]),
    )
    return results
      .listBetween(groupId, startDay, endDay)
      .map((result) => ({ ...result, accuracy: accuracyOf(result.score, best.get(result.day) ?? 0) }))
  }

  const summaryOf = (played: ScoredResult[]): SeasonSummary => ({
    challenges: new Set(played.map((r) => r.day)).size,
    plays: played.length,
    perfect: played.filter((r) => r.accuracy === 100).length,
    players: new Set(played.map((r) => r.userId)).size,
  })

  /**
   * La classifica finale: chi esce dopo, o cambia nome, non cambia il podio. Contano tutti quelli che hanno giocato.
   * Restituisce null se la stagione non è finita o se nessuno ha giocato.
   */
  const finalSeason = (group: Group, season: SeasonDates, now = Date.now()): SeasonStanding[] | null => {
    const saved = seasons.list(group.id, season.id)
    if (saved.length > 0) return saved
    if (season.endDate >= dayIn(group.timeZone, now)) return null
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
      seasons.save(group.id, season.id, standings, now)
      seasons.saveSummary(group.id, season.id, summaryOf(played), now)
      return seasons.list(group.id, season.id)
    })
  }

  /** Il riepilogo del bancone (anche per le stagioni la cui classifica era stata salvata prima dei riepiloghi). */
  const finalSummary = (group: Group, season: SeasonDates, now = Date.now()): SeasonSummary | null => {
    const saved = seasons.findSummary(group.id, season.id)
    if (saved) return saved
    if (!finalSeason(group, season, now)) return null
    seasons.saveSummary(group.id, season.id, summaryOf(scoredBetween(group.id, season.startDate, season.endDate)), now)
    return seasons.findSummary(group.id, season.id)
  }

  /** Salva tutte le stagioni finite del gruppo che non sono ancora salvate. Restituisce quante ne ha salvate. */
  const closePending = (group: Group, now = Date.now()) => {
    const currentStart = seasonDates(seasonIdOf(dayIn(group.timeZone, now))).startDate
    let closed = 0
    for (const id of seasons.listPending(group.id, currentStart)) {
      if (finalSummary(group, seasonDates(id), now)) closed++
    }
    return closed
  }

  return {
    scoredBetween,
    finalSeason,
    finalSummary,
    closePending,
    closeAllPending(now = Date.now()) {
      let closed = 0
      for (const group of groups.listAll()) closed += closePending(group, now)
      return closed
    },
  }
}

export type SeasonArchive = ReturnType<typeof createSeasonArchive>
