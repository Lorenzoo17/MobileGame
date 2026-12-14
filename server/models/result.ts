import type { FerryMove } from '../../shared/api.ts'
import type { GameId } from '../../shared/games.ts'

export type Result = {
  groupId: string
  userId: string
  /** Giorno della sfida nel fuso del gruppo, AAAA-MM-GG. */
  day: string
  gameId: GameId
  score: number
  /** A parità di punteggio vince il più alto. Nel Traghetto è il carburante avanzato. */
  tiebreak: number
  move: FerryMove | null
  createdAt: number
}
