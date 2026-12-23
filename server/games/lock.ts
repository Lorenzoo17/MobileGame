import { GAMES } from '../../shared/games.ts'
import {
  acceptableLock,
  countCoins,
  generateLockData,
  LOCK_LIMIT_MS,
  lockAccuracy,
  lockMoveSchema,
  sampleLockMoves,
  type LockData,
  type LockMove,
} from '../../shared/lock.ts'
import type { GameModule } from './types.ts'

/**
 * Lo scrigno dei premi: un turno solo, una serratura dopo l'altra finché la forcina non si rompe. Gli scrigni sono uguali
 * per tutti. Il telefono manda dove si è premuto e per quanto: se si è aperto o rotto qualcosa lo decide il server.
 */
export const lockGame: GameModule<LockData, LockMove> = {
  id: 'scrigno',
  info: GAMES.scrigno,
  rulesVersion: 1,
  generate: () => generateLockData(),
  moveSchema: lockMoveSchema,
  evaluate: countCoins,
  accuracy: (_data, { score }) => lockAccuracy(score),
  invalidMoveMessage: 'Queste mosse non tornano.',
  sampleMoves: sampleLockMoves,
  rounds: {
    limitsMs: () => [LOCK_LIMIT_MS],
    view: (data) => data,
    roundSchema: lockMoveSchema.nullable(),
    acceptRound: (data, _round, move: LockMove, elapsedMs) => acceptableLock(data, move, elapsedMs),
    assemble: ([move]: (LockMove | null)[]) => move ?? { pushes: [] },
    split: (move) => [move],
  },
}
