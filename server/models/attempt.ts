/** Un turno iniziato di una partita a tempo. */
export type AttemptRound = {
  startedAt: number
  /** Il turno è finito: con la mossa, o con null se il tempo è scaduto senza mossa. */
  done: boolean
  move: unknown
}

/** Un tentativo della sfida del giorno, nei giochi a turni. In results finisce il migliore. */
export type Attempt = {
  groupId: string
  userId: string
  day: string
  /** 1 = il primo della giornata. Ogni numero ha la sua partita, uguale per tutto il gruppo. */
  number: number
  rounds: AttemptRound[]
  createdAt: number
  /** null finché è in corso. */
  finishedAt: number | null
  score: number | null
  accuracy: number | null
  forfeit: boolean
}
