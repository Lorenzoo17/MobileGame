import type { ComponentType } from 'react'
import type { ChallengeResultsDto } from '../../../../shared/api.ts'

export type PlayProps<Data, Move> = {
  data: Data
  /** Il colore del proprio avatar. */
  color: string
  pending: boolean
  error?: string
  onSubmit: (move: Move) => void
  /** Avvisa quando c'è una partita iniziata, che uscendo andrebbe persa. */
  onStarted: (started: boolean) => void
}

/**
 * Tutto ciò che l'app deve sapere di un minigioco. Le pagine (regole, partita, prova, risultati)
 * sono le stesse per tutti: cambia solo quello che il modulo mette dentro.
 */
export type ClientGame<Data, Move> = {
  /** La partita ufficiale, con un solo invio. */
  Play: ComponentType<PlayProps<Data, Move>>
  /** Una partita di prova che non passa dal server e si ripete quanto si vuole. */
  Practice: ComponentType<{ color: string; home: string }>
  /** Schema con legenda nella schermata delle regole: solo per i giochi che ne hanno bisogno. */
  Guide?: ComponentType
  /** Il confronto fra le mosse nella pagina dei risultati. */
  Comparison: ComponentType<{ results: ChallengeResultsDto<Data, Move> }>
  /** Il punteggio a parole: "18 passeggeri". */
  describeScore: (score: number) => string
  /** Come si chiama una mossa: "rotta", "rotte". */
  moveName: { one: string; many: string }
  /** Cosa decide fra due punteggi uguali, per la nota sotto il confronto. */
  tiebreakNote: string
}
