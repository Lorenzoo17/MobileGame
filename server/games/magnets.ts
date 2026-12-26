import {
  acceptableMagnets,
  countMagnets,
  magnetsAccuracy,
  magnetsMoveSchema,
  MAGNETS_LIMIT_MS,
  generateMagnetsData,
  sampleMagnetsMoves,
  type MagnetsData,
  type MagnetsMove,
} from '../../shared/magnets.ts'
import { GAMES } from '../../shared/games.ts'
import type { GameModule } from './types.ts'

/**
 * Magneti impazziti: un turno solo, senza fine. Ogni anello vale da 50 a 100 punti, secondo quanto si è al centro.
 * Il telefono manda solo quando i magneti cambiano: qui si rifà la discesa e si contano i punti.
 */
export const magnetsGame: GameModule<MagnetsData, MagnetsMove> = {
  id: 'magneti',
  info: GAMES.magneti,
  // 2: pallina più svelta e percorso più difficile da subito.
  rulesVersion: 2,
  generate: () => generateMagnetsData(),
  moveSchema: magnetsMoveSchema,
  evaluate: countMagnets,
  accuracy: (_data, { score }) => magnetsAccuracy(score),
  invalidMoveMessage: 'Questa discesa non torna.',
  sampleMoves: sampleMagnetsMoves,
  rounds: {
    limitsMs: () => [MAGNETS_LIMIT_MS],
    view: (data) => data,
    roundSchema: magnetsMoveSchema.nullable(),
    acceptRound: (data, _round, move: MagnetsMove, elapsedMs) => acceptableMagnets(data, move, elapsedMs),
    assemble: ([move]: (MagnetsMove | null)[]) => move ?? { turns: [] },
    split: (move) => [move],
  },
}
