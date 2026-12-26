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
}

/** null se questa versione dell'app non conosce ancora il gioco (o non lo conosce più). */
export const wordsOf = (id: string): GameWords | null => (Object.hasOwn(GAME_WORDS, id) ? GAME_WORDS[id as GameId] : null)

/** Il punteggio a parole; chi ha abbandonato una partita a tempo ha perso la sfida. */
export const scoreText = (gameId: string, score: number, forfeit = false) =>
  forfeit ? 'sfida persa' : (wordsOf(gameId)?.score(score) ?? String(score))

/** Quello che si legge in classifica per tutti i giochi: la precisione, base dei punti. */
export const precisionText = (accuracy: number, forfeit = false) => (forfeit ? 'sfida persa' : `precisione ${accuracy}%`)
