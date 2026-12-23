import { GAMES } from '../../shared/games.ts'
import {
  acceptablePopcorn,
  countPopcorn,
  generatePopcornData,
  POPCORN_LIMIT_MS,
  popcornAccuracy,
  popcornMoveSchema,
  samplePopcornMoves,
  type PopcornData,
  type PopcornMove,
} from '../../shared/popcorn.ts'
import type { GameModule } from './types.ts'

/**
 * Popcorn al volo: un turno solo, un quadrante dopo l'altro finché non si brucia. I quadranti sono uguali per tutti.
 * Il telefono manda solo quando si è toccato: dov'era l'ago e quanti popcorn sono usciti lo decide il server.
 */
export const popcornGame: GameModule<PopcornData, PopcornMove> = {
  id: 'popcorn',
  info: GAMES.popcorn,
  rulesVersion: 1,
  generate: () => generatePopcornData(),
  moveSchema: popcornMoveSchema,
  evaluate: countPopcorn,
  accuracy: (_data, { score }) => popcornAccuracy(score),
  invalidMoveMessage: 'Questi tocchi non tornano.',
  sampleMoves: samplePopcornMoves,
  rounds: {
    limitsMs: () => [POPCORN_LIMIT_MS],
    view: (data) => data,
    roundSchema: popcornMoveSchema.nullable(),
    acceptRound: (data, _round, move: PopcornMove, elapsedMs) => acceptablePopcorn(data, move, elapsedMs),
    assemble: ([move]: (PopcornMove | null)[]) => move ?? { taps: [] },
    split: (move) => [move],
  },
}
