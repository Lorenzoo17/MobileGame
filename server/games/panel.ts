import { GAMES } from '../../shared/games.ts'
import {
  acceptablePanel,
  countPrizes,
  generatePanelData,
  samplePanelMoves,
  PANEL_LIMIT_MS,
  panelAccuracy,
  panelMoveSchema,
  type PanelData,
  type PanelMove,
} from '../../shared/panel.ts'
import type { GameModule } from './types.ts'

/**
 * Il pannello dei premi: un turno solo, un livello dopo l'altro finché non ne finisce uno senza premi o senza tempo. I pannelli sono
 * uguali per tutti. Il telefono manda quali caselle si sono toccate e quando: i gettoni li conta il server.
 */
export const panelGame: GameModule<PanelData, PanelMove> = {
  id: 'pannello',
  info: GAMES.pannello,
  rulesVersion: 1,
  generate: () => generatePanelData(),
  moveSchema: panelMoveSchema,
  evaluate: countPrizes,
  accuracy: (_data, { score }) => panelAccuracy(score),
  invalidMoveMessage: 'Queste mosse non tornano.',
  sampleMoves: samplePanelMoves,
  rounds: {
    limitsMs: () => [PANEL_LIMIT_MS],
    view: (data) => data,
    roundSchema: panelMoveSchema.nullable(),
    acceptRound: (data, _round, move: PanelMove, elapsedMs) => acceptablePanel(data, move, elapsedMs),
    assemble: ([move]: (PanelMove | null)[]) => move ?? { steps: [] },
    split: (move) => [move],
  },
}
