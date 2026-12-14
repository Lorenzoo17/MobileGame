import type { FerryMap } from '../../shared/ferry.ts'
import type { GameId } from '../../shared/games.ts'

export type Challenge = {
  groupId: string
  /** Giorno nel fuso del gruppo, AAAA-MM-GG. */
  day: string
  gameId: GameId
  /** Con i prossimi giochi diventerà un'unione di tipi, uno per gioco. */
  data: FerryMap
  createdAt: number
}
