/** Il risultato comune: uguale per ogni gioco, è quello che usano classifica, boss e traguardi. */
export type Result = {
  groupId: string
  userId: string
  /** Giorno della sfida nel fuso del gruppo, AAAA-MM-GG. */
  day: string
  gameId: string
  /** Punteggio del gioco: più alto è meglio. */
  score: number
  /** A parità di punteggio vince il più alto. */
  tiebreak: number
  /** Da 0 a 100, decisa dal gioco: 100 = partita perfetta. */
  accuracy: number
  /** Partita a turni abbandonata a metà: la sfida è persa e vale zero punti. */
  forfeit: boolean
  /** Il tentativo da cui viene, da 1: dice con quali dati è stata giocata la mossa. */
  attempt: number
  /** La mossa giocata, per rivederla nel confronto. La forma la decide il gioco. */
  move: unknown
  createdAt: number
}
