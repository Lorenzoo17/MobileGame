import { GAMES } from '../../shared/games.ts'
import {
  acceptableThief,
  countCandies,
  generateThiefData,
  sampleThiefMoves,
  THIEF_LIMIT_MS,
  thiefAccuracy,
  thiefMoveSchema,
  type ThiefData,
  type ThiefMove,
} from '../../shared/thief.ts'
import type { GameModule } from './types.ts'

/**
 * Il ladro di caramelle: un turno solo, finché non ti prendono o non finisce il tempo. La fiera e i giri dei guardiani sono
 * uguali per tutti. Il telefono manda solo dove si è toccato e quando: qui si rifà tutta la partita e si contano i gettoni.
 */
export const thiefGame: GameModule<ThiefData, ThiefMove> = {
  id: 'ladro',
  info: GAMES.ladro,
  rulesVersion: 1,
  generate: () => generateThiefData(),
  moveSchema: thiefMoveSchema,
  evaluate: countCandies,
  accuracy: (_data, { score }) => thiefAccuracy(score),
  invalidMoveMessage: 'Questi passi non tornano.',
  sampleMoves: sampleThiefMoves,
  rounds: {
    limitsMs: () => [THIEF_LIMIT_MS],
    view: (data) => data,
    roundSchema: thiefMoveSchema.nullable(),
    acceptRound: (data, _round, move: ThiefMove, elapsedMs) => acceptableThief(data, move, elapsedMs),
    assemble: ([move]: (ThiefMove | null)[]) => move ?? { taps: [] },
    split: (move) => [move],
  },
}
