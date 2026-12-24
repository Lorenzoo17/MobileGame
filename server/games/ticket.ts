import { GAMES } from '../../shared/games.ts'
import {
  acceptableTickets,
  countTickets,
  generateTicketData,
  sampleTicketMoves,
  TICKET_LIMIT_MS,
  ticketAccuracy,
  ticketMoveSchema,
  type TicketData,
  type TicketMove,
} from '../../shared/ticket.ts'
import type { GameModule } from './types.ts'

/**
 * Il biglietto segreto: un turno solo, un livello dopo l'altro finché non finiscono le prove o il tempo. I biglietti sono
 * uguali per tutti. Il telefono manda quali biglietti si sono provati e quando: i gettoni li conta il server.
 */
export const ticketGame: GameModule<TicketData, TicketMove> = {
  id: 'biglietto',
  info: GAMES.biglietto,
  rulesVersion: 1,
  generate: () => generateTicketData(),
  moveSchema: ticketMoveSchema,
  evaluate: countTickets,
  accuracy: (_data, { score }) => ticketAccuracy(score),
  invalidMoveMessage: 'Queste mosse non tornano.',
  sampleMoves: sampleTicketMoves,
  rounds: {
    limitsMs: () => [TICKET_LIMIT_MS],
    view: (data) => data,
    roundSchema: ticketMoveSchema.nullable(),
    acceptRound: (data, _round, move: TicketMove, elapsedMs) => acceptableTickets(data, move, elapsedMs),
    assemble: ([move]: (TicketMove | null)[]) => move ?? { picks: [] },
    split: (move) => [move],
  },
}
