import type { z } from 'zod'
import type { GameInfo } from '../../shared/games.ts'

/** Quello che un gioco restituisce per una mossa valida: è il "risultato comune" che usano classifica, boss e traguardi. */
export type Outcome = {
  /** Il punteggio del gioco (nel Traghetto, i passeggeri). Più alto è meglio. */
  score: number
  /** A parità di punteggio vince il più alto (nel Traghetto, il carburante avanzato). */
  tiebreak: number
}

/**
 * Tutto ciò che il server deve sapere di un minigioco. Per aggiungerne uno basta scrivere un modulo
 * così e registrarlo in registry.ts: partite, punti e classifiche non cambiano.
 */
export type GameModule<Data, Move> = {
  id: string
  /** Nome, regole e durata, come li mostra l'app. */
  info: GameInfo
  /** Sale quando cambiano le regole; ogni sfida ricorda quella con cui è nata. */
  rulesVersion: number
  /** I dati della sfida del giorno, uguali per tutto il gruppo. */
  generate(): Data
  /** Forma della mossa che arriva dal telefono. */
  moveSchema: z.ZodType<Move>
  /** Ricontrolla la mossa sui dati della sfida. null = mossa non valida. */
  evaluate(data: Data, move: Move): Outcome | null
  /** Il punteggio massimo con questi dati, per i giochi che ne hanno uno: nei risultati si legge "il massimo era…". */
  best?(data: Data): number
  /**
   * La precisione di un risultato, da 0 a 100: 100 solo per la partita perfetta. La regola la sceglie il gioco
   * (in proporzione al massimo, al minimo, a fasce…; vedi shared/games.ts); il server la arrotonda fra 0 e 100
   * e la salva con il risultato. Conta per il profilo, le medaglie e i traguardi delle partite perfette.
   */
  accuracy(data: Data, outcome: Outcome, move: Move): number
  invalidMoveMessage: string
  /** Alcune mosse valide, per i dati di prova. */
  sampleMoves(data: Data): Move[]
}

// I dati di ogni gioco hanno una forma diversa: fuori dal modulo restano generici.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGame = GameModule<any, any>
