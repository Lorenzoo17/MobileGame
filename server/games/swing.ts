import { GAMES } from '../../shared/games.ts'
import {
  acceptableSwing,
  countSwing,
  generateSwingData,
  sampleSwingMoves,
  SWING_LIMIT_MS,
  swingAccuracy,
  swingMoveSchema,
  type SwingData,
  type SwingMove,
} from '../../shared/swing.ts'
import type { GameModule } from './types.ts'

/**
 * Il grande volo: un turno solo, da un appiglio all'altro per un minuto, o finché si cade. Il telefono manda solo quando si è premuto e
 * quando si è lasciato: qui si rifà tutto il volo e si contano metri, cerchi e capriole.
 */
export const swingGame: GameModule<SwingData, SwingMove> = {
  id: 'volo',
  info: GAMES.volo,
  rulesVersion: 2,
  generate: () => generateSwingData(),
  moveSchema: swingMoveSchema,
  evaluate: countSwing,
  accuracy: (_data, { score }) => swingAccuracy(score),
  invalidMoveMessage: 'Questo volo non torna.',
  sampleMoves: sampleSwingMoves,
  rounds: {
    limitsMs: () => [SWING_LIMIT_MS],
    view: (data) => data,
    roundSchema: swingMoveSchema.nullable(),
    acceptRound: (data, _round, move: SwingMove, elapsedMs) => acceptableSwing(data, move, elapsedMs),
    assemble: ([move]: (SwingMove | null)[]) => move ?? { turns: [] },
    split: (move) => [move],
  },
}
