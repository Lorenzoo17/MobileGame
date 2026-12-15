import type { GameId } from '../../shared/games.ts'

/** Il risultato comune: uguale per ogni gioco, è quello che usano classifica, boss e traguardi. */
export type Result = {
  groupId: string
  userId: string
  /** Giorno della sfida nel fuso del gruppo, AAAA-MM-GG. */
  day: string
  gameId: GameId
  /** Punteggio del gioco: più alto è meglio. */
  score: number
  /** A parità di punteggio vince il più alto. */
  tiebreak: number
  /** La mossa giocata, per rivederla nel confronto. La forma la decide il gioco. */
  move: unknown
  createdAt: number
}

/** Un risultato con la sua precisione: 100 = perfetto, calcolata sul massimo della sfida di quel giorno. */
export type ScoredResult = Result & { accuracy: number }
