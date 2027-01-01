import { z } from 'zod'
import { accuracyOf } from '../shared/games.ts'
import type { GameModule } from '../server/games/types.ts'

export type CountData = { max: number }
export type CountMove = { value: number; spare?: number }

/** Il punteggio perfetto del gioco di prova. */
export const TEST_MAX = 10

/**
 * Il gioco di prova dei test: finto e prevedibile, per provare tutto quello che non dipende dal gioco
 * (giornate, punti, classifiche, profilo, traguardi…) senza sapere niente del Traghetto o di altri giochi.
 * Si sceglie un numero da 0 a 10: è il punteggio, e 10 è la partita perfetta (precisione = numero × 10).
 * "spare" fa da spareggio. Un numero sopra 10 è una mossa non valida.
 */
export const testGame: GameModule<CountData, CountMove> = {
  id: 'prova',
  info: {
    id: 'prova',
    name: 'Gioco di prova',
    tagline: 'Scegli un numero.',
    duration: '1 secondo',
    rules: ['Scegli un numero da 0 a 10: più è alto, meglio è.'],
    points: 'Il numero scelto.',
  },
  rulesVersion: 1,
  generate: () => ({ max: TEST_MAX }),
  moveSchema: z.strictObject({ value: z.number().int().min(0).max(99), spare: z.number().int().min(0).max(99).optional() }),
  evaluate: (data, { value, spare = 0 }) => (value > data.max ? null : { score: value, tiebreak: spare }),
  best: (data) => data.max,
  accuracy: (data, { score }) => accuracyOf(score, data.max),
  invalidMoveMessage: 'Il numero è troppo alto.',
  sampleMoves: (data) => Array.from({ length: data.max + 1 }, (_, value) => ({ value })),
}
