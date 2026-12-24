import type { ComponentType, ReactNode } from 'react'
import type { AttemptDto, ChallengeResultsDto } from '../../../../shared/api.ts'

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

/** La partita dei giochi a tempo: un turno alla volta, con quello che dice il server. */
export type TimedPlayProps<View, RoundMove> = {
  attempt: AttemptDto<View, RoundMove>
  /** Il colore del proprio avatar. */
  color: string
  pending: boolean
  error?: string
  /** Comincia il turno dopo. */
  onNext: () => void
  /** Manda la mossa del turno in corso; null = tempo finito senza mossa. */
  onMove: (move: RoundMove | null) => void
  /** Cosa mostrare a partita finita (il pulsante per i risultati). */
  end: ReactNode
}

/** La prova libera. Nella pagina dei giochi di prova si gioca anche con tutti i livelli. */
export type PracticeProps = {
  /** Il colore del proprio avatar. */
  color: string
  /** Dove porta il pulsante alla fine. */
  home: string
  /** Il testo di quel pulsante. */
  homeLabel?: string
  /** Tutti i livelli invece del solo primo. */
  full?: boolean
}

/** I risultati con i dati della sfida: il confronto si mostra solo quando si possono vedere. */
export type VisibleResults<Data, Move> = ChallengeResultsDto<Data, Move> & { data: Data }

/**
 * Tutto ciò che l'app deve sapere di un minigioco. Le pagine (regole, partita, prova, risultati)
 * sono le stesse per tutti: cambia solo quello che il modulo mette dentro.
 */
export type ClientGame<Data, Move, View = unknown, RoundMove = unknown> = {
  /** La partita ufficiale, con un solo invio. */
  Play?: ComponentType<PlayProps<Data, Move>>
  /** Al posto di Play nei giochi a tempo: un turno alla volta, e uscendo la sfida è persa. */
  Timed?: ComponentType<TimedPlayProps<View, RoundMove>>
  /** Una partita di prova che non passa dal server e si ripete quanto si vuole. */
  Practice: ComponentType<PracticeProps>
  /** Schema con legenda nella schermata delle regole: solo per i giochi che ne hanno bisogno. */
  Guide?: ComponentType
  /** Il confronto fra le mosse nella pagina dei risultati. */
  Comparison: ComponentType<{ results: VisibleResults<Data, Move> }>
  /** Il punteggio a parole: "18 passeggeri". */
  describeScore: (score: number) => string
  /** La frase sul massimo nei risultati, se "Il massimo era …" non suona bene. */
  bestNote?: (best: number, data: Data | null) => string
  /** Come si chiama una mossa: "rotta", "rotte". */
  moveName: { one: string; many: string }
  /** Cosa decide fra due punteggi uguali, per la nota sotto il confronto. */
  tiebreakNote: string | ((data: Data) => string)
}
