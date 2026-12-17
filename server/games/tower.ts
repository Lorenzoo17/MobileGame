import { GAMES } from '../../shared/games.ts'
import {
  acceptableDrops,
  complete,
  countTower,
  dropsSchema,
  generateTowerData,
  sampleTowerMoves,
  TOWER_LIMITS_MS,
  towerAccuracy,
  towerMoveSchema,
  type TowerData,
  type TowerMove,
} from '../../shared/tower.ts'
import type { GameModule } from './types.ts'

/**
 * Torre di peluche, senza fine. Il punteggio sono i premi rimasti in piedi fino alla prima caduta, lo spareggio
 * il margine dell'appoggio più precario. Una torre per turno, con il tempo: il telefono riceve i premi di una torre
 * quando comincia e alla fine manda i tocchi, da cui il server ricostruisce la torre. Se un premio cade, o la torre
 * non è completa allo scadere del tempo, la partita è finita.
 */
export const towerGame: GameModule<TowerData, TowerMove> = {
  id: 'torre',
  info: GAMES.torre,
  rulesVersion: 5,
  generate: () => generateTowerData(),
  moveSchema: towerMoveSchema,
  evaluate: countTower,
  accuracy: (_data, { score }) => towerAccuracy(score),
  invalidMoveMessage: 'Questi tocchi non tornano con i premi della torre.',
  sampleMoves: sampleTowerMoves,
  rounds: {
    // Tanti turni quante torri: le sfide nate con le regole di prima ne hanno solo tre.
    limitsMs: (data) => TOWER_LIMITS_MS.slice(0, data.levels.length),
    view: (data, round) => data.levels[round],
    // Allo zero arrivano i tocchi fatti fino a lì.
    roundSchema: dropsSchema.nullable(),
    acceptRound: (data, round, drops: number[], elapsedMs) => acceptableDrops(data.levels[round]!, drops, elapsedMs),
    assemble: (drops: (number[] | null)[]) => ({ drops: drops.map((d) => d ?? []) }),
    split: ({ drops }) => drops,
    over: (data, round, drops: number[] | null) => !complete(data.levels[round]!, drops),
  },
}
