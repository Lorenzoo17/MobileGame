import { randomInt } from 'node:crypto'
import { allRoutes, bestScore, checkRoute, ferryMoveSchema, type FerryMap, type FerryMove } from '../../shared/ferry.ts'
import { generateFerryMap } from '../../shared/ferryGenerator.ts'
import { accuracyOf, GAMES } from '../../shared/games.ts'
import type { GameModule } from './types.ts'

export const ferryGame: GameModule<FerryMap, FerryMove> = {
  id: 'traghetto',
  info: GAMES.traghetto,
  rulesVersion: 1,
  generate: () => generateFerryMap(() => randomInt(2 ** 32) / 2 ** 32),
  moveSchema: ferryMoveSchema,
  evaluate(map, { route }) {
    const check = checkRoute(map, route)
    return check.valid ? { score: check.passengers, tiebreak: map.fuel - check.fuelUsed } : null
  },
  best: bestScore,
  // In proporzione alla rotta migliore: 12 passeggeri se se ne potevano portare 16 = 75.
  accuracy: (map, { score }) => accuracyOf(score, bestScore(map)),
  invalidMoveMessage: 'Questa rotta non arriva alla Boa con il carburante che hai.',
  sampleMoves: (map) => allRoutes(map).filter((route) => checkRoute(map, route).valid).map((route) => ({ route })),
}
