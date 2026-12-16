/** Un turno iniziato di una partita a tempo. */
export type AttemptRound = {
  startedAt: number
  /** Il turno è finito: con la mossa, o con null se il tempo è scaduto senza mossa. */
  done: boolean
  move: unknown
}

/** Una partita a turni in corso. È finita quando c'è il risultato. */
export type Attempt = {
  groupId: string
  userId: string
  day: string
  rounds: AttemptRound[]
  createdAt: number
}
