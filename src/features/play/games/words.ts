import type { GameId } from '../../../../shared/games.ts'

/*
 * Le parole di ogni gioco che servono anche senza aprirlo: nel profilo, nei risultati, nella pagina di oggi.
 * Stanno qui e non nel modulo del gioco, che si scarica solo quando si gioca.
 */

const counted =
  (one: string, many: string) =>
  (n: number): string =>
    `${n.toLocaleString('it-IT')} ${n === 1 ? one : many}`

const metres = counted('metro', 'metri')
const points = counted('punto', 'punti')
const coins = counted('gettone', 'gettoni')
const prizes = counted('premio', 'premi')
/** I secondi con la virgola: "12,40 s". */
export const secondsText = (ms: number, digits = 2) =>
  `${(ms / 1000).toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits })} s`

export const percentText = (percent: number) =>
  `${percent.toLocaleString('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`

export type GameWords = {
  /** Il punteggio a parole: "18 passeggeri". */
  score: (score: number) => string
  /** Come si chiamano le mosse, al femminile plurale: "le rotte". */
  moves: string
}

export const GAME_WORDS: Record<GameId, GameWords> = {
  traghetto: { score: coins, moves: 'rotte' },
  luci: { score: counted('luce', 'luci'), moves: 'sequenze' },
  torre: { score: prizes, moves: 'torri' },
  cilindri: { score: prizes, moves: 'partite' },
  valigia: { score: points, moves: 'valigie' },
  rullo: { score: counted('pedana', 'pedane'), moves: 'pedane' },
  trenino: { score: points, moves: 'partite' },
  tennis: { score: points, moves: 'palline' },
  canoa: { score: metres, moves: 'discese' },
  corsa: { score: metres, moves: 'corse' },
  // Nelle biglie il punteggio è quanto manca a 6 metri di distanza (WORST_MM in shared/marbles.ts).
  biglie: { score: (score) => `${((6_000 - score) / 10).toFixed(1).replace('.', ',')} cm`, moves: 'piste' },
  gelati: { score: points, moves: 'gelaterie' },
  banda: { score: points, moves: 'esibizioni' },
  ingorgo: { score: counted('veicolo', 'veicoli'), moves: 'partite' },
  pesca: { score: points, moves: 'partite' },
  filo: { score: counted('livello', 'livelli'), moves: 'partite' },
  tubi: { score: counted('granita', 'granite'), moves: 'partite' },
  popcorn: { score: counted('popcorn', 'popcorn'), moves: 'partite' },
  scrigno: { score: coins, moves: 'partite' },
  biglietto: { score: coins, moves: 'partite' },
  pannello: { score: coins, moves: 'partite' },
  ladro: { score: coins, moves: 'partite' },
  magneti: { score: points, moves: 'partite' },
  strada: { score: metres, moves: 'corse' },
  conquista: { score: points, moves: 'partite' },
  volo: { score: points, moves: 'partite' },
  gravita: { score: points, moves: 'corse' },
  equilibrio: { score: points, moves: 'camminate' },
  // Qui il punteggio è quanto manca al tempo peggiore: 5 secondi in cinque prove, 190 secondi in dieci conti (shared/quick).
  riflessi: { score: (score) => secondsText(1_000 - score / 5, 3), moves: 'prove' },
  conti: { score: (score) => secondsText(190_000 - score), moves: 'risposte' },
  centro: { score: (score) => percentText(score / 100), moves: 'mire' },
  blocchi: { score: counted('blocco', 'blocchi'), moves: 'torri' },
  coltelli: { score: points, moves: 'partite' },
  frecce: { score: counted('freccia', 'frecce'), moves: 'partite' },
  serpente: { score: counted('caramella', 'caramelle'), moves: 'partite' },
  corda: { score: counted('salto', 'salti'), moves: 'partite' },
  // Anche qui si parte dal peggio: 9 secondi di errore, 190 e 105 secondi di tempo, 100% di errore (shared/quick).
  cronometro: { score: (score) => `${secondsText(9_000 - score, 3)} totali`, moves: 'prove' },
  palloncini: { score: (score) => secondsText(190_000 - score), moves: 'partite' },
  colori: { score: points, moves: 'risposte' },
  rana: { score: points, moves: 'partite' },
  intruso: { score: counted('intruso', 'intrusi'), moves: 'partite' },
  misura: { score: (score) => `${percentText((10_000 - score) / 100)} di errore`, moves: 'misure' },
  ghiaccio: { score: points, moves: 'partite' },
  mosca: { score: points, moves: 'partite' },
  quanti: { score: points, moves: 'risposte' },
  gonfia: { score: (score) => secondsText(105_000 - score), moves: 'partite' },
  polarita: { score: counted('scintilla', 'scintille'), moves: 'partite' },
  pollaio: { score: counted('giro giusto', 'giri giusti'), moves: 'risposte' },
  cerchio: { score: (score) => percentText(score / 100), moves: 'prove' },
  lampadine: { score: counted('lampadina', 'lampadine'), moves: 'partite' },
  uova: { score: points, moves: 'partite' },
}

/** null se questa versione dell'app non conosce ancora il gioco (o non lo conosce più). */
export const wordsOf = (id: string): GameWords | null => (Object.hasOwn(GAME_WORDS, id) ? GAME_WORDS[id as GameId] : null)

/** Il punteggio a parole; chi ha abbandonato una partita a tempo ha perso la partita. */
export const scoreText = (gameId: string, score: number, forfeit = false) =>
  forfeit ? 'partita persa' : (wordsOf(gameId)?.score(score) ?? String(score))

/** Quello che si legge in classifica per tutti i giochi: la precisione, base dei punti. */
export const precisionText = (accuracy: number, forfeit = false) => (forfeit ? 'partita persa' : `precisione ${accuracy}%`)
