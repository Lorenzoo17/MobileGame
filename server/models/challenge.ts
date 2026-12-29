export type Challenge = {
  id: string
  groupId: string
  /** Giorno nel fuso del gruppo, AAAA-MM-GG. */
  day: string
  gameId: string
  /** La versione delle regole del gioco con cui è nata. */
  rulesVersion: number
  /** Forma decisa dal gioco: la legge solo il suo modulo in server/games. */
  data: unknown
  /** Il punteggio massimo possibile: 100% di precisione. */
  bestScore: number | null
  createdAt: number
  /** La partita del secondo tentativo, uguale per tutti anche lei. null finché nessuno la comincia. */
  second: { data: unknown; bestScore: number | null } | null
  /** Quando nessuno ha più tentativi: da lì i punti sono definitivi. */
  closedAt: number | null
}
