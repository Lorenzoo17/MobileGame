import { randomInt } from 'node:crypto'
import { z } from 'zod'
import {
  acceptableFerry,
  dataOf,
  FERRY_LIMIT_MS,
  ferryAccuracy,
  ferryBest,
  ferryMoveSchema,
  ferryOutcome,
  NO_TRIPS,
  oldFerryMoveSchema,
  sampleFerryMoves,
  type FerryData,
  type FerryMap,
  type FerryMove,
  type OldFerryMove,
} from '../../shared/ferry.ts'
import { generateFerryData } from '../../shared/ferryGenerator.ts'
import { GAMES } from '../../shared/games.ts'
import type { GameModule } from './types.ts'

/**
 * L'ultimo traghetto: un turno solo con cinque viaggi a tempo, e le mappe uguali per tutti. Il telefono manda quando si è
 * salpati e per dove: i gettoni li conta il server.
 * Fino alle regole 1 la sfida era una mappa sola, senza tempo: quelle già giocate si leggono ancora (dataOf, ferryOutcome).
 */
export const ferryGame: GameModule<FerryData | FerryMap, FerryMove | OldFerryMove> = {
  id: 'traghetto',
  info: GAMES.traghetto,
  rulesVersion: 2,
  generate: () => generateFerryData(() => randomInt(2 ** 32) / 2 ** 32),
  moveSchema: z.union([ferryMoveSchema, oldFerryMoveSchema]),
  evaluate: ferryOutcome,
  best: ferryBest,
  accuracy: (data, { score }) => ferryAccuracy(data, score),
  invalidMoveMessage: 'Questi viaggi non tornano.',
  sampleMoves: (data) => sampleFerryMoves(dataOf(data)),
  rounds: {
    limitsMs: () => [FERRY_LIMIT_MS],
    view: dataOf,
    roundSchema: ferryMoveSchema.nullable(),
    acceptRound: (data, _round, move: FerryMove, elapsedMs) => acceptableFerry(dataOf(data), move, elapsedMs),
    assemble: ([move]: (FerryMove | null)[]) => move ?? NO_TRIPS,
    split: (move) => [move],
  },
}
