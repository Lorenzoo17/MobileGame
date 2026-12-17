import { GAMES } from '../../shared/games.ts'
import {
  acceptableTaps,
  cleared,
  countLights,
  generateLightsData,
  LIGHTS_LIMITS_MS,
  lightsAccuracy,
  lightsMoveSchema,
  roundOf,
  sampleLightsMoves,
  tapsSchema,
  type LightsData,
  type LightsMove,
} from '../../shared/lights.ts'
import type { GameModule } from './types.ts'

/**
 * Luci nella notte, senza fine. Il punteggio sono le luci riaccese di fila fino al primo errore. Si gioca una
 * sequenza alla volta: il telefono la riceve solo quando comincia, con il tempo per guardarla e per rispondere;
 * al primo tocco sbagliato, o se il tempo finisce prima, la partita è finita.
 */
export const lightsGame: GameModule<LightsData, LightsMove> = {
  id: 'luci',
  info: GAMES.luci,
  rulesVersion: 3,
  generate: () => generateLightsData(),
  moveSchema: lightsMoveSchema,
  evaluate: countLights,
  accuracy: (_data, { score }) => lightsAccuracy(score),
  invalidMoveMessage: 'Ogni sequenza ha al massimo un tocco per lampo.',
  sampleMoves: sampleLightsMoves,
  rounds: {
    // Tanti turni quante sequenze: le sfide nate con le regole di prima ne hanno solo tre.
    limitsMs: (data) => LIGHTS_LIMITS_MS.slice(0, data.sequences.length),
    view: roundOf,
    // Allo zero arrivano i tocchi fatti fino a lì, anche nessuno.
    roundSchema: tapsSchema.nullable(),
    acceptRound: (data, round, taps: number[]) => acceptableTaps(data.sequences[round], taps),
    assemble: (taps: (number[] | null)[]) => ({ taps: taps.map((t) => t ?? []) }),
    split: ({ taps }) => taps,
    over: (data, round, taps: number[] | null) => !cleared(data.sequences[round]!, taps),
  },
}
