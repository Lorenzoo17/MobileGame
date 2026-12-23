import {
  acceptableFishing,
  countFishing,
  FISHING_LIMIT_MS,
  fishingAccuracy,
  fishingMoveSchema,
  generateFishingData,
  sampleFishingMoves,
  type FishingData,
  type FishingMove,
} from '../../shared/fishing.ts'
import { GAMES } from '../../shared/games.ts'
import type { GameModule } from './types.ts'

/**
 * La pesca magnetica: un turno solo di un minuto, con 10 pescate. La vasca è uguale per tutti.
 * Il telefono manda solo dove e quando si è rilasciato il magnete: qui si rifà la pesca e si contano i punti.
 */
export const fishingGame: GameModule<FishingData, FishingMove> = {
  id: 'pesca',
  info: GAMES.pesca,
  rulesVersion: 1,
  generate: () => generateFishingData(),
  moveSchema: fishingMoveSchema,
  evaluate: countFishing,
  accuracy: (_data, { score }) => fishingAccuracy(score),
  invalidMoveMessage: 'Questa pesca non torna.',
  sampleMoves: sampleFishingMoves,
  rounds: {
    limitsMs: () => [FISHING_LIMIT_MS],
    view: (data) => data,
    roundSchema: fishingMoveSchema.nullable(),
    acceptRound: (data, _round, move: FishingMove, elapsedMs) => acceptableFishing(data, move, elapsedMs),
    assemble: ([move]: (FishingMove | null)[]) => move ?? { casts: [] },
    split: (move) => [move],
  },
}
