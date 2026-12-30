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
 * Per i giochi a turni con il tempo. Il giocatore vede un turno alla volta, solo quando inizia,
 * e ogni turno si salva appena finisce: ricaricare o uscire non permette di rifarlo.
 * Alla fine i turni diventano una mossa normale, che si valuta con evaluate.
 */
export type Rounds<Data, Move, RoundMove> = {
  /** Il tempo di ogni turno, in millisecondi: quanti sono i turni lo dice la lunghezza. */
  limitsMs(data: Data): number[]
  /** Quello che il giocatore vede del turno: niente dei turni successivi. */
  view(data: Data, round: number): unknown
  /** La mossa di un turno; null = tempo finito senza una mossa. */
  roundSchema: z.ZodType<RoundMove | null>
  /**
   * Ricontrolla la mossa del turno sui dati (null è sempre accettato). elapsedMs è quanto è passato, per il server,
   * dall'inizio del turno: i giochi di riflessi lo usano per rifiutare un tocco dichiarato più tardi di così.
   */
  acceptRound(data: Data, round: number, move: RoundMove, elapsedMs: number): boolean
  /** Mette insieme i turni (null dove il tempo è finito senza mossa) nella mossa completa. */
  assemble(moves: (RoundMove | null)[]): Move
  /** Il contrario di assemble: la mossa completa divisa nei suoi turni (per i test e i dati di prova). */
  split(move: Move): (RoundMove | null)[]
  /**
   * Solo per i giochi senza fine (shared/endless.ts): true se questo turno chiude la partita, cioè al primo errore
   * (anche il tempo finito senza mossa). I turni che restano non si giocano e contano come vuoti.
   */
  over?(data: Data, round: number, move: RoundMove | null): boolean
  /**
   * Solo per i giochi dove conta quanto ci hai messo: la mossa da salvare, con il tempo che ha misurato il server
   * (elapsedMs) al posto di quello dichiarato dal telefono.
   */
  stamp?(data: Data, round: number, move: RoundMove, elapsedMs: number): RoundMove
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
   * e la salva con il risultato. Conta solo per le partite perfette (medaglie e traguardi), non per i gettoni.
   */
  accuracy(data: Data, outcome: Outcome, move: Move): number
  invalidMoveMessage: string
  /** Alcune mosse valide, per i dati di prova. */
  sampleMoves(data: Data): Move[]
  /** Solo per i giochi a tempo: si gioca un turno alla volta invece di mandare la mossa intera. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  rounds?: Rounds<Data, Move, any>
}

// I dati di ogni gioco hanno una forma diversa: fuori dal modulo restano generici.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyGame = GameModule<any, any>
