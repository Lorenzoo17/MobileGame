import { GAMES } from '../../shared/games.ts'
import {
  acceptableRun,
  arrived,
  countTrain,
  generateTrainData,
  sampleTrainMoves,
  trainAccuracy,
  TRAIN_LIMITS_MS,
  trainMoveSchema,
  trainRunSchema,
  type TrainData,
  type TrainMove,
  type TrainRun,
} from '../../shared/train.ts'
import type { GameModule } from './types.ts'

/**
 * Trenino a gettoni, senza fine. Ogni livello finito vale 10 punti più le mosse avanzate; a parità conta il tempo,
 * che misura il server. Una mappa alla volta: il telefono la riceve solo quando comincia. Le mosse si rifanno qui;
 * se il trenino non arriva alla bandiera la partita è finita.
 */
export const trainGame: GameModule<TrainData, TrainMove> = {
  id: 'trenino',
  info: GAMES.trenino,
  rulesVersion: 1,
  generate: () => generateTrainData(),
  moveSchema: trainMoveSchema,
  evaluate: countTrain,
  accuracy: (_data, { score }) => trainAccuracy(score),
  invalidMoveMessage: 'Il trenino non può fare questa strada.',
  sampleMoves: sampleTrainMoves,
  rounds: {
    limitsMs: (data) => TRAIN_LIMITS_MS.slice(0, data.maps.length),
    view: (data, round) => data.maps[round],
    // Allo zero arriva la strada fatta fino a lì.
    roundSchema: trainRunSchema.nullable(),
    acceptRound: (data, round, run: TrainRun, elapsedMs) => acceptableRun(data.maps[round]!, run, elapsedMs),
    stamp: (_data, round, run: TrainRun, elapsedMs) => ({ ...run, ms: Math.min(TRAIN_LIMITS_MS[round]!, Math.max(0, elapsedMs)) }),
    assemble: (runs: (TrainRun | null)[]) => ({ runs: runs.map((run, i) => run ?? { path: '', ms: TRAIN_LIMITS_MS[i]! }) }),
    split: ({ runs }) => runs,
    over: (data, round, run: TrainRun | null) => !arrived(data.maps[round]!, run),
  },
}
