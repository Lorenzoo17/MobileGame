import { GAMES } from '../../shared/games.ts'
import {
  acceptableGelato,
  countGelato,
  GELATO_LIMIT_MS,
  gelatoAccuracy,
  gelatoMoveSchema,
  generateGelatoData,
  sampleGelatoMoves,
  type GelatoData,
  type GelatoMove,
} from '../../shared/gelato.ts'
import type { GameModule } from './types.ts'

/**
 * Gelati al volo: un turno solo, senza fine, finché non si perdono tre clienti.
 * Il telefono manda solo i tocchi e quando sono stati fatti: qui si rifà la giornata e si contano i punti.
 */
export const gelatoGame: GameModule<GelatoData, GelatoMove> = {
  id: 'gelati',
  info: GAMES.gelati,
  rulesVersion: 1,
  generate: () => generateGelatoData(),
  moveSchema: gelatoMoveSchema,
  evaluate: countGelato,
  accuracy: (_data, { score }) => gelatoAccuracy(score),
  invalidMoveMessage: 'Questi gelati non tornano.',
  sampleMoves: sampleGelatoMoves,
  rounds: {
    limitsMs: () => [GELATO_LIMIT_MS],
    view: (data) => data,
    roundSchema: gelatoMoveSchema.nullable(),
    acceptRound: (data, _round, move: GelatoMove, elapsedMs) => acceptableGelato(data, move, elapsedMs),
    assemble: ([move]: (GelatoMove | null)[]) => move ?? { taps: [] },
    split: (move) => [move],
  },
}
