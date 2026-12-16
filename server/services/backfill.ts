import { clampAccuracy } from '../../shared/games.ts'
import type { Context } from '../context.ts'
import { transaction } from '../db/database.ts'

/**
 * All'avvio: le sfide e le partite nate prima che massimo (migrazione 010) e precisione (013) si salvassero
 * li ricevono una volta per tutte, calcolati dal loro gioco. Restituisce quante righe ha sistemato.
 * Un gioco che il server non conosce più resta com'è (precisione 0).
 */
export function fillMissing({ db, daos: { challenges, results }, games }: Context) {
  let filled = 0
  transaction(db, () => {
    for (const c of challenges.listMissingBest()) {
      const best = games.find(c.gameId)?.best?.(c.data)
      if (best === undefined) continue
      challenges.setBest(c.id, best)
      filled++
    }
    for (const r of results.listMissingAccuracy()) {
      const game = games.find(r.gameId)
      const challenge = challenges.find(r.groupId, r.day)
      if (!game || !challenge) continue
      results.setAccuracy(r, clampAccuracy(game.accuracy(challenge.data, { score: r.score, tiebreak: r.tiebreak }, r.move)))
      filled++
    }
  })
  return filled
}
