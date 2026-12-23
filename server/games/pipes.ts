import { GAMES } from '../../shared/games.ts'
import {
  acceptablePipes,
  countPipes,
  generatePipesData,
  PIPES_LIMIT_MS,
  pipesAccuracy,
  pipesMoveSchema,
  samplePipesMoves,
  type PipesData,
  type PipesMove,
} from '../../shared/pipes.ts'
import type { GameModule } from './types.ts'

/**
 * Sciroppo nei tubi: un turno solo, una macchina dopo l'altra finché lo sciroppo non esce. Le macchine sono uguali per
 * tutti. Il telefono manda cosa si è scoperto e scambiato, e quando: qui lo sciroppo scorre di nuovo e si conta.
 */
export const pipesGame: GameModule<PipesData, PipesMove> = {
  id: 'tubi',
  info: GAMES.tubi,
  rulesVersion: 1,
  generate: () => generatePipesData(),
  moveSchema: pipesMoveSchema,
  evaluate: countPipes,
  accuracy: (_data, { score }) => pipesAccuracy(score),
  invalidMoveMessage: 'Questi scambi non tornano.',
  sampleMoves: samplePipesMoves,
  rounds: {
    limitsMs: () => [PIPES_LIMIT_MS],
    view: (data) => data,
    roundSchema: pipesMoveSchema.nullable(),
    acceptRound: (data, _round, move: PipesMove, elapsedMs) => acceptablePipes(data, move, elapsedMs),
    assemble: ([move]: (PipesMove | null)[]) => move ?? { levels: [] },
    split: (move) => [move],
  },
}
