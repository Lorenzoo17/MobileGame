import { GAMES, type GameId } from '../../shared/games.ts'
import { arrowsRules } from '../../shared/quick/arrows.ts'
import { centerRules } from '../../shared/quick/center.ts'
import type { QuickRules } from '../../shared/quick/common.ts'
import { knivesRules } from '../../shared/quick/knives.ts'
import { mathsRules } from '../../shared/quick/maths.ts'
import { reactRules } from '../../shared/quick/react.ts'
import { ropeRules } from '../../shared/quick/rope.ts'
import { snakeRules } from '../../shared/quick/snake.ts'
import { stackRules } from '../../shared/quick/stack.ts'
import { stopwatchRules } from '../../shared/quick/stopwatch.ts'
import { orderRules } from '../../shared/quick/order.ts'
import { inkRules } from '../../shared/quick/ink.ts'
import { frogRules } from '../../shared/quick/frog.ts'
import { oddRules } from '../../shared/quick/odd.ts'
import { measureRules } from '../../shared/quick/measure.ts'
import { iceRules } from '../../shared/quick/ice.ts'
import { flyRules } from '../../shared/quick/fly.ts'
import { howmanyRules } from '../../shared/quick/howmany.ts'
import { inflateRules } from '../../shared/quick/inflate.ts'
import { sparksRules } from '../../shared/quick/sparks.ts'
import { coopRules } from '../../shared/quick/coop.ts'
import { circleRules } from '../../shared/quick/circle.ts'
import { bulbsRules } from '../../shared/quick/bulbs.ts'
import { eggsRules } from '../../shared/quick/eggs.ts'
import type { GameModule } from './types.ts'

/** Quanto può essere in anticipo l'orologio del telefono su quello del server. */
const SLACK_MS = 300

/** I giochi veloci (shared/quick): un turno solo, e il punteggio lo rifà il server dai gesti. */
function quickGame<Data, Move>(id: GameId, rules: QuickRules<Data, Move>): GameModule<Data, Move> {
  const { stamp } = rules
  return {
    id,
    info: GAMES[id],
    rulesVersion: 1,
    generate: () => rules.generate(),
    moveSchema: rules.schema,
    evaluate: rules.count,
    accuracy: (_data, { score }) => rules.accuracy(score),
    invalidMoveMessage: 'Questa partita non torna.',
    sampleMoves: rules.samples,
    rounds: {
      limitsMs: () => [rules.limitMs],
      view: (data) => data,
      roundSchema: rules.schema.nullable(),
      acceptRound: (data, _round, move: Move, elapsedMs) =>
        rules.count(data, move) !== null && rules.lasts(data, move) <= elapsedMs + SLACK_MS,
      assemble: ([move]: (Move | null)[]) => move ?? rules.empty,
      split: (move) => [move],
      ...(stamp && { stamp: (data: Data, _round: number, move: Move, elapsedMs: number) => stamp(data, move, elapsedMs) }),
    },
  }
}

export const quickGames = [
  quickGame('riflessi', reactRules),
  quickGame('conti', mathsRules),
  quickGame('centro', centerRules),
  quickGame('blocchi', stackRules),
  quickGame('coltelli', knivesRules),
  quickGame('frecce', arrowsRules),
  quickGame('serpente', snakeRules),
  quickGame('corda', ropeRules),
  quickGame('cronometro', stopwatchRules),
  quickGame('palloncini', orderRules),
  quickGame('colori', inkRules),
  quickGame('rana', frogRules),
  quickGame('intruso', oddRules),
  quickGame('misura', measureRules),
  quickGame('ghiaccio', iceRules),
  quickGame('mosca', flyRules),
  quickGame('quanti', howmanyRules),
  quickGame('gonfia', inflateRules),
  quickGame('polarita', sparksRules),
  quickGame('pollaio', coopRules),
  quickGame('cerchio', circleRules),
  quickGame('lampadine', bulbsRules),
  quickGame('uova', eggsRules),
] as const
