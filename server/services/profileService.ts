import type { ProfileDto } from '../../shared/api.ts'
import { GAMES } from '../../shared/games.ts'
import { dayPoints } from '../../shared/season.ts'
import type { Daos } from '../dao/index.ts'
import { transaction, type Database } from '../db/database.ts'
import { gameModule } from '../games/registry.ts'
import { dayIn } from '../lib/season.ts'

/** Quante partite recenti mostra lo storico. */
export const HISTORY_SIZE = 30

/** Le sfide nate prima che il massimo si salvasse lo ricevono una volta, all'avvio. */
export function fillMissingBestScores(db: Database, { challenges }: Daos) {
  const missing = challenges.listMissingBest()
  if (missing.length === 0) return 0
  transaction(db, () => {
    for (const c of missing) challenges.setBest(c.id, gameModule(c.gameId).best(c.data) as number)
  })
  return missing.length
}

/**
 * Il profilo di una persona, da tutti i suoi gruppi. Somme e piazzamenti li calcola il database:
 * qui arrivano solo una riga per gioco e le ultime partite, anche dopo anni di gioco.
 */
export function createProfileService(daos: Daos) {
  const { profile } = daos

  return {
    get(userId: string): ProfileDto {
      const now = Date.now()
      const todays = Object.fromEntries(profile.listGroupZones(userId).map((g) => [g.id, dayIn(g.timeZone, now)]))
      const games = profile.listGames(userId, todays)
      const podiums = profile.listPodiums(userId)
      const sum = (pick: (g: (typeof games)[number]) => number) => games.reduce((total, g) => total + pick(g), 0)
      return {
        played: sum((g) => g.plays),
        wins: sum((g) => g.wins),
        perfect: sum((g) => g.perfect),
        seasonWins: podiums.filter((p) => p.position === 1).length,
        games: games.map((g) => ({ game: GAMES[g.gameId], plays: g.plays, bestScore: g.bestScore, bestAccuracy: g.bestAccuracy })),
        podiums,
        history: profile.listRecent(userId, todays, HISTORY_SIZE).map((p) => ({
          groupId: p.groupId,
          groupName: p.groupName,
          date: p.day,
          game: GAMES[p.gameId],
          score: p.score,
          accuracy: p.accuracy,
          position: p.position,
          players: p.players,
          points: dayPoints(p.beaten, p.day),
          decided: p.decided,
        })),
      }
    },
  }
}

export type ProfileService = ReturnType<typeof createProfileService>
