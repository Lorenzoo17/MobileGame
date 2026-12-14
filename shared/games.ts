/** Catalogo dei giochi e rotazione settimanale (pagina 12 del PDF). */

export const GAME_IDS = ['traghetto', 'asta', 'posta'] as const
export type GameId = (typeof GAME_IDS)[number]

export type GameInfo = {
  id: GameId
  name: string
  tagline: string
  duration: string
  rules: string[]
  /** Diventa true quando il minigioco è pronto. */
  available: boolean
}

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
      'La rotta con più passeggeri possibile vale 100 punti, le altre in proporzione.',
    ],
    available: true,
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
    available: false,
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
    available: false,
  },
}

/** Indice 0 = lunedì. */
const ROTATION: readonly GameId[] = ['traghetto', 'asta', 'posta', 'traghetto', 'asta', 'posta', 'traghetto']

/** Finché un gioco non è pronto, al suo posto c'è il Traghetto: così si gioca ogni giorno. */
export function gameForWeekday(weekday: number): GameInfo {
  const game = GAMES[ROTATION[weekday]]
  return game.available ? game : GAMES.traghetto
}
