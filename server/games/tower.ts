import { GAMES } from '../../shared/games.ts'
import {
  acceptableDrops,
  countTower,
  dropsSchema,
  generateTowerData,
  PRIZES,
  sampleTowerMoves,
  TOWER_LIMIT_MS,
  towerAccuracy,
  towerMoveSchema,
  type TowerData,
  type TowerMove,
} from '../../shared/tower.ts'
import type { GameModule } from './types.ts'

/**
 * Torre di peluche. Il punteggio sono i premi rimasti in piedi, lo spareggio il margine dell'appoggio più precario.
 * Un turno solo, con il tempo: il telefono riceve i premi quando comincia e alla fine manda i tocchi,
 * da cui il server ricostruisce la torre.
 */
export const towerGame: GameModule<TowerData, TowerMove> = {
  id: 'torre',
  info: GAMES.torre,
  rulesVersion: 1,
  generate: () => generateTowerData(),
  moveSchema: towerMoveSchema,
  evaluate: countTower,
  best: () => PRIZES,
  accuracy: (_data, { score }) => towerAccuracy(score),
  invalidMoveMessage: 'Questi tocchi non tornano con i premi della torre.',
  sampleMoves: sampleTowerMoves,
  rounds: {
    limitsMs: () => [TOWER_LIMIT_MS],
    view: (data) => data,
    // Allo zero arrivano i tocchi fatti fino a lì.
    roundSchema: dropsSchema.nullable(),
    acceptRound: (data, _round, drops: number[], elapsedMs) => acceptableDrops(data, drops, elapsedMs),
    assemble: ([drops]: (number[] | null)[]) => ({ drops: drops ?? [] }),
    split: ({ drops }) => [drops],
  },
}
