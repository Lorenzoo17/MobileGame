import { GAMES } from '../../shared/games.ts'
import {
  acceptableTaps,
  countLights,
  generateLightsData,
  LIGHTS_LIMITS_MS,
  lightsAccuracy,
  lightsMoveSchema,
  MAX_LIGHTS,
  roundOf,
  sampleLightsMoves,
  tapsSchema,
  type LightsData,
  type LightsMove,
} from '../../shared/lights.ts'
import type { GameModule } from './types.ts'

/**
 * Luci nella notte. Il punteggio sono le luci riaccese (un tocco giusto nel posto giusto), lo spareggio
 * la serie più lunga di tocchi giusti di fila. Si gioca una sequenza alla volta: il telefono la riceve
 * solo quando comincia, con il tempo per guardarla e per rispondere.
 */
export const lightsGame: GameModule<LightsData, LightsMove> = {
  id: 'luci',
  info: GAMES.luci,
  rulesVersion: 1,
  generate: () => generateLightsData(),
  moveSchema: lightsMoveSchema,
  evaluate: countLights,
  best: () => MAX_LIGHTS,
  accuracy: (_data, { score }) => lightsAccuracy(score),
  invalidMoveMessage: 'Ogni sequenza ha al massimo un tocco per lampo.',
  sampleMoves: sampleLightsMoves,
  rounds: {
    limitsMs: () => LIGHTS_LIMITS_MS,
    view: roundOf,
    // Allo zero arrivano i tocchi fatti fino a lì, anche nessuno.
    roundSchema: tapsSchema.nullable(),
    acceptRound: (data, round, taps: number[]) => acceptableTaps(data.sequences[round], taps),
    assemble: (taps: (number[] | null)[]) => ({ taps: taps.map((t) => t ?? []) }),
    split: ({ taps }) => taps,
  },
}
