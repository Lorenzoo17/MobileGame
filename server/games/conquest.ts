import {
  acceptableConquest,
  CONQUEST_LIMIT_MS,
  conquestAccuracy,
  conquestMoveSchema,
  countConquest,
  generateConquestData,
  sampleConquestMoves,
  type ConquestData,
  type ConquestMove,
} from '../../shared/conquest.ts'
import { GAMES } from '../../shared/games.ts'
import type { GameModule } from './types.ts'

/**
 * Conquista la pista: un turno solo, arena dopo arena finché ci sono cuori. Il telefono manda solo i cambi di direzione
 * e quando: qui si rifà tutta la partita, nemici compresi, e si contano i punti.
 */
export const conquestGame: GameModule<ConquestData, ConquestMove> = {
  id: 'conquista',
  info: GAMES.conquista,
  rulesVersion: 1,
  generate: () => generateConquestData(),
  moveSchema: conquestMoveSchema,
  evaluate: countConquest,
  accuracy: (_data, { score }) => conquestAccuracy(score),
  invalidMoveMessage: 'Questa partita non torna.',
  sampleMoves: sampleConquestMoves,
  rounds: {
    limitsMs: () => [CONQUEST_LIMIT_MS],
    view: (data) => data,
    roundSchema: conquestMoveSchema.nullable(),
    acceptRound: (data, _round, move: ConquestMove, elapsedMs) => acceptableConquest(data, move, elapsedMs),
    assemble: ([move]: (ConquestMove | null)[]) => move ?? { turns: '' },
    split: (move) => [move],
  },
}
