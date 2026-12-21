import { GAMES } from '../../shared/games.ts'
import {
  acceptableRunner,
  countRunner,
  generateRunnerData,
  RUNNER_LIMIT_MS,
  runnerAccuracy,
  runnerMoveSchema,
  sampleRunnerMoves,
  type RunnerData,
  type RunnerMove,
} from '../../shared/runner.ts'
import type { GameModule } from './types.ts'

/**
 * Corsa al tramonto: un turno solo, senza fine. Un punto al metro fino al primo urto; a parità contano i centimetri.
 * Il telefono manda solo quando si è premuto e lasciato: qui si rifà la corsa e si trova l'urto.
 */
export const runnerGame: GameModule<RunnerData, RunnerMove> = {
  id: 'corsa',
  info: GAMES.corsa,
  rulesVersion: 1,
  generate: () => generateRunnerData(),
  moveSchema: runnerMoveSchema,
  evaluate: countRunner,
  accuracy: (_data, { score }) => runnerAccuracy(score),
  invalidMoveMessage: 'Questi salti non tornano.',
  sampleMoves: sampleRunnerMoves,
  rounds: {
    limitsMs: () => [RUNNER_LIMIT_MS],
    view: (data) => data,
    roundSchema: runnerMoveSchema.nullable(),
    acceptRound: (data, _round, move: RunnerMove, elapsedMs) => acceptableRunner(data, move, elapsedMs),
    assemble: ([move]: (RunnerMove | null)[]) => move ?? { presses: [] },
    split: (move) => [move],
  },
}
