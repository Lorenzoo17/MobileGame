import type { GameId } from '../../shared/games.ts'

export type Challenge = {
  id: string
  groupId: string
  /** Giorno nel fuso del gruppo, AAAA-MM-GG. */
  day: string
  gameId: GameId
  /** La versione delle regole del gioco con cui è nata. */
  rulesVersion: number
  /** Forma decisa dal gioco: la legge solo il suo modulo in server/games. */
  data: unknown
  /** Il punteggio massimo possibile: 100% di precisione. */
  bestScore: number | null
  createdAt: number
  /** Quando hanno giocato tutti. Da lì nessuno può più giocarla, nemmeno chi entra dopo. */
  closedAt: number | null
}
