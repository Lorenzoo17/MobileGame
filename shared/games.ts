/** Catalogo dei giochi: quello che l'app mostra. Le regole che il server applica stanno in server/games. */

export const GAME_IDS = ['traghetto', 'asta', 'posta'] as const
export type GameId = (typeof GAME_IDS)[number]

export type GameInfo = {
  /** Un gioco del catalogo, o uno che questa versione dell'app non conosce ancora. */
  id: GameId | (string & {})
  name: string
  tagline: string
  duration: string
  rules: string[]
}

/*
 * Precisione di una partita, da 0 a 100: 100 vuol dire partita perfetta.
 * Ogni gioco sceglie la sua regola (in server/games): queste sono le più comuni, pronte da usare.
 * 100 esce solo per il risultato perfetto davvero, mai per un arrotondamento (99,6 resta 99).
 */

/** Più è meglio, in proporzione al massimo possibile: 12 passeggeri su 16 = 75. */
export function accuracyOf(score: number, best: number): number {
  if (best <= 0) return 0
  return score >= best ? 100 : clampAccuracy(Math.min(99, Math.round((100 * score) / best)))
}

/** Meno è meglio (tempo, mosse, errori), in proporzione al minimo possibile: 8 mosse se ne bastavano 6 = 75. */
export function accuracyOfLeast(value: number, least: number): number {
  if (value <= least) return 100
  return least > 0 ? clampAccuracy(Math.min(99, Math.round((100 * least) / value))) : 0
}

/** Un numero intero fra 0 e 100, qualunque cosa calcoli il gioco. */
export const clampAccuracy = (value: number) => (Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 0)

export const GAMES: Record<GameId, GameInfo> = {
  traghetto: {
    id: 'traghetto',
    name: 'L’ultimo traghetto',
    tagline: 'Disegna la rotta più ricca.',
    duration: '45–90 secondi',
    rules: [
      'Tocca le isole per disegnare la rotta dal Porto alla Boa.',
      'Fai salire più passeggeri che puoi.',
      'Ogni tratto consuma carburante: deve bastare fino alla Boa.',
      'Più passeggeri porti, più amici batti: ogni amico battuto vale punti in classifica.',
    ],
  },
  asta: {
    id: 'asta',
    name: 'Asta di mezzanotte',
    tagline: 'Prevedi le offerte degli amici.',
    duration: '30–60 secondi',
    rules: [
      'Dividi 6 gettoni fra tre lotti, in segreto.',
      'Ogni lotto va all’offerta più alta.',
      'In caso di pareggio il lotto resta invenduto.',
    ],
  },
  posta: {
    id: 'posta',
    name: 'Posta di rimbalzo',
    tagline: 'Un tiro solo, fallo bene.',
    duration: '20–40 secondi',
    rules: [
      'Mira con il pollice e rilascia la busta.',
      'Può rimbalzare una sola volta.',
      '3 punti per la consegna, 2 in più se passi sul timbro.',
    ],
  },
}
