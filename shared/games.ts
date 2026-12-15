/** Catalogo dei giochi: quello che l'app mostra. Le regole che il server applica stanno in server/games. */

export const GAME_IDS = ['traghetto', 'asta', 'posta'] as const
export type GameId = (typeof GAME_IDS)[number]

export type GameInfo = {
  id: GameId
  name: string
  tagline: string
  duration: string
  rules: string[]
}

/** Precisione di una partita: 100 per il risultato perfetto, il resto in proporzione. Vale per tutti i giochi. */
export const accuracyOf = (score: number, best: number) => (best > 0 ? Math.round((100 * score) / best) : 0)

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
