import assert from 'node:assert/strict'
import { test } from 'node:test'
import { quickGames } from '../server/games/quick.ts'
import { scoreText } from '../src/features/play/games/words.ts'
import { ARROWS_MS, arrowsRules, readSwipes, STUN_MS } from '../shared/quick/arrows.ts'
import { centerRules, PAPER, percentOf } from '../shared/quick/center.ts'
import { TICK_MS } from '../shared/quick/common.ts'
import { aimKnives, angleAt, beginKnives, KNIVES_TICKS, knivesRules, throwKnife, type KnivesData } from '../shared/quick/knives.ts'
import { MATHS_LIMIT_MS, mathsRules, mathsTime, MISSING_MS, SUMS, WRONG_MS } from '../shared/quick/maths.ts'
import { EARLY, reactRules, SLOW_MS, TRIES } from '../shared/quick/react.ts'
import { AIR, aimRope, clears, edgeOf, passesOf, playRope, ropeRules, TURNS } from '../shared/quick/rope.ts'
import { ahead, beginSnake, cellOf, COLS, GROW, playSnake, ROWS, snakeRules, stepSnake, type SnakeData } from '../shared/quick/snake.ts'
import {
  aimStack,
  axisOf,
  beginStack,
  dropBlock,
  heightOf,
  NEAT,
  playStack,
  ROW,
  SIDE,
  slide,
  stackRules,
  SWING,
} from '../shared/quick/stack.ts'
import { aimFly, beginFly, CATCH, FLUTTERS, FLY_TICKS, flyRules, placeOn, playFly, stepFly, swat, TALL } from '../shared/quick/fly.ts'
import { aimFrog, beginFrog, driftOf, FROG_TICKS, frogRules, holdFor, hop, playFrog, SETTLE, type FrogData } from '../shared/quick/frog.ts'
import { EXACT_POINTS, heapPoints, howmanyRules, RANGES, THING, TRAY } from '../shared/quick/howmany.ts'
import { followIce, HEART, icePoints, iceRules, playIce } from '../shared/quick/ice.ts'
import { INFLATE_MS, inflateRules, inflateTime, INFLATE_WORST_MS, LEAK, playInflate } from '../shared/quick/inflate.ts'
import { cardOf, INK_MS, INK_STUN_MS, inkRules, readAnswers, rightTint, worthOf } from '../shared/quick/ink.ts'
import { measureRules, missBy, SHEET } from '../shared/quick/measure.ts'
import { ODD_MS, ODD_SLIP_MS, oddRules, readTouches } from '../shared/quick/odd.ts'
import { BALLOONS, LEFT_MS, ORDER_LIMIT_MS, orderRules, orderTime, SLIP_MS } from '../shared/quick/order.ts'
import { missOf, stopwatchRules, WORST_MISS_MS } from '../shared/quick/stopwatch.ts'
import {
  ARRIVALS,
  aimSparks,
  beginSparks,
  CALM,
  FLIP_GAP,
  flipPole,
  playSparks,
  spiky,
  sparksRules,
  stepSparks,
} from '../shared/quick/sparks.ts'
import { coopRules, HEN, insideOf, paceOf, ROOM, TURNS as COOP_TURNS } from '../shared/quick/coop.ts'
import { circleRules, LEAST_RADIUS, markOf, POINTS, tidy, wobbly, type Spot } from '../shared/quick/circle.ts'
import {
  aimBulbs,
  beginBulbs,
  BLUE_FROM,
  bulbsRules,
  CELLS,
  codeOf,
  HOLD,
  PINK_FROM,
  playBulbs,
  pressBulb,
  releaseBulb,
  REST,
  stepBulbs,
} from '../shared/quick/bulbs.ts'
import {
  aimEggs,
  beginEggs,
  DROPS,
  EGG_READ,
  eggsRules,
  GOLD,
  LIVES,
  NESTS,
  playEggs,
  ROTTEN,
  SPRING,
  stepEggs,
  WHITE,
  type EggKind,
} from '../shared/quick/eggs.ts'

for (const game of quickGames) {
  test(`${game.info.name}: chi non fa niente prende quasi zero, e una partita non può durare più del tempo passato`, () => {
    const data = game.generate()
    const nothing = game.rounds!.assemble([null])
    const outcome = game.evaluate(data as never, nothing as never)!
    assert.ok(outcome.score >= 0)
    assert.ok(game.accuracy(data as never, outcome, nothing as never) <= 6, `${game.id}: ${outcome.score}`)
    const [best] = game.sampleMoves(data as never)
    const long = quickLength(game.id, data, best)
    if (long > 1_000) assert.equal(game.rounds!.acceptRound(data as never, 0, best, long - 800), false)
    assert.equal(game.rounds!.acceptRound(data as never, 0, best, long), true)
  })
}
const RULES = {
  riflessi: reactRules,
  conti: mathsRules,
  centro: centerRules,
  blocchi: stackRules,
  coltelli: knivesRules,
  frecce: arrowsRules,
  serpente: snakeRules,
  corda: ropeRules,
  cronometro: stopwatchRules,
  palloncini: orderRules,
  colori: inkRules,
  rana: frogRules,
  intruso: oddRules,
  misura: measureRules,
  ghiaccio: iceRules,
  mosca: flyRules,
  quanti: howmanyRules,
  gonfia: inflateRules,
  polarita: sparksRules,
  pollaio: coopRules,
  cerchio: circleRules,
  lampadine: bulbsRules,
  uova: eggsRules,
} as Record<string, { lasts(data: unknown, move: unknown): number }>
const quickLength = (id: string, data: unknown, move: unknown) => RULES[id]!.lasts(data, move)

test('i punteggi a parole: tempi, percentuali e quantità', () => {
  assert.equal(scoreText('riflessi', TRIES * SLOW_MS - 1_215), '0,243 s')
  assert.equal(scoreText('conti', 190_000 - 21_340), '21,34 s')
  assert.equal(scoreText('centro', 9_734), '97,34%')
  assert.equal(scoreText('corda', 1), '1 salto')
  assert.equal(scoreText('cronometro', 3 * WORST_MISS_MS - 310), '0,310 s totali')
  assert.equal(scoreText('palloncini', orderRules.count(orderRules.generate(), { popped: 20, wrong: 1, ms: 18_250 })!.score), '20,25 s')
  assert.equal(scoreText('misura', 9_640), '3,60% di errore')
  assert.equal(scoreText('gonfia', INFLATE_WORST_MS - 14_300), '14,30 s')
  assert.equal(scoreText('cerchio', 9_673), '96,73%')
  assert.equal(scoreText('pollaio', 1), '1 giro giusto')
})

test('riflessi: troppo presto o mai vale un secondo', () => {
  const data = reactRules.generate()
  assert.ok(data.waits.every((ms) => ms >= 1_300 && ms <= 4_300))
  assert.equal(reactRules.count(data, { times: [250, 250, EARLY, 250, 250] })!.score, 5_000 - 2_000)
  assert.equal(reactRules.count(data, { times: [250] })!.score, 750)
  assert.equal(reactRules.schema.safeParse({ times: [60] }).success, false, 'nessuno è così svelto')
})

test('conti: ogni conto è giusto, con quattro risposte diverse e una sola esatta', () => {
  for (let i = 0; i < 300; i++) {
    const { sums } = mathsRules.generate()
    assert.equal(sums.length, SUMS)
    for (const { text, options, right } of sums) {
      const value = Number(new Function(`return ${text.replaceAll('−', '-').replaceAll('×', '*').replaceAll(':', '/')}`)())
      assert.equal(options[right], value, text)
      assert.equal(new Set(options).size, 4, text)
      assert.ok(options.every((n) => Number.isInteger(n) && n >= 0))
    }
  }
})

test('conti: sbagliare costa, tirare a caso non conviene, e il server controlla il tempo', () => {
  const data = mathsRules.generate()
  const right = data.sums.map((s) => s.right)
  const wrongFirst = right.map((pick, i) => (i ? pick : (pick + 1) % 4))
  assert.equal(mathsTime(data, { picks: right, ms: 20_000 }), 20_000)
  assert.equal(mathsTime(data, { picks: wrongFirst, ms: 20_000 }), 20_000 + WRONG_MS)
  assert.equal(mathsTime(data, { picks: right.slice(1), ms: 20_000 }) >= MATHS_LIMIT_MS + MISSING_MS, true)
  // A caso se ne sbagliano tre su quattro: 3 secondi a conto, più di quanto ci vuole a farlo.
  assert.ok(WRONG_MS * 0.75 >= 3_000)
  assert.equal(mathsRules.stamp!(data, { picks: right, ms: 5_000 }, 40_000).ms, 36_000)
  assert.equal(mathsRules.stamp!(data, { picks: right, ms: 20_000 }, 21_800).ms, 20_000)
  assert.equal(mathsRules.count(data, { picks: right, ms: 400 }), null)
})

test('centro: ogni figura sta nel foglio, il centro vale 100 e allontanandosi si scende', () => {
  for (let i = 0; i < 100; i++) {
    const { shapes } = centerRules.generate()
    assert.equal(new Set(shapes.map((s) => s.kind)).size, shapes.length, 'tutte diverse')
    for (const s of shapes) {
      const reach = s.kind === 'cerchio' ? s.w / 2 : Math.min(Math.hypot(s.w, s.h) / 2, PAPER / 2)
      assert.ok(s.x - reach >= -1 && s.x + reach <= PAPER + 1 && s.y - reach >= -1 && s.y + reach <= PAPER + 1, s.kind)
      assert.equal(percentOf(s, [s.x, s.y]), 100)
      assert.ok(percentOf(s, [s.x + 5, s.y]) > percentOf(s, [s.x + 20, s.y]))
      assert.equal(percentOf(s, [s.x + 400, s.y]), 0)
    }
  }
  assert.equal(centerRules.accuracy(10_000), 100)
  assert.equal(centerRules.accuracy(9_949), 99)
})

test('frecce: le giuste avanzano, le sbagliate fermano un attimo', () => {
  const data = { dirs: [0, 1, 2, 3] as (0 | 1 | 2 | 3)[] }
  assert.deepEqual(readSwipes(data, { swipes: [0, 300 * 4 + 1] }), { right: 2, wrong: 0, last: 300 })
  assert.equal(readSwipes(data, { swipes: [1, 300 * 4] }), null, 'durante la pausa non si può')
  assert.deepEqual(readSwipes(data, { swipes: [1, STUN_MS * 4] }), { right: 1, wrong: 1, last: STUN_MS })
  assert.equal(readSwipes(data, { swipes: [0, (ARROWS_MS + 1) * 4 + 1] }), null)
  const { dirs } = arrowsRules.generate()
  assert.ok(dirs.every((dir, i) => i < 2 || dir !== dirs[i - 1] || dir !== dirs[i - 2]))
})

test('blocchi: il centro non taglia, chi sporge si accorcia, chi manca ha finito', () => {
  const w = beginStack()
  const ticksFor = (n: number, off: number) => (SWING + off) / slide(n)
  dropBlock(w, ticksFor(1, NEAT - 0.5))
  assert.equal(w.blocks[1]!.w, SIDE)
  dropBlock(w, ticksFor(2, 20))
  assert.ok(Math.abs(w.blocks[2]!.d - 80) < 1e-6 && Math.abs(w.blocks[2]!.z - 10) < 1e-6)
  assert.ok(Math.abs(w.scrap!.d - 20) < 1e-6 && Math.abs(w.scrap!.z - 60) < 1e-6)
  dropBlock(w, ticksFor(3, 120))
  assert.equal(w.over, true)
  assert.equal(heightOf(w), 2)
  assert.equal(playStack({ taps: [0] })!.over, true)
  const row = playStack(aimStack((n) => (n === 1 ? 30 : 0), ROW + 4))!
  assert.ok(row.blocks.at(-1)!.w > 70, 'dopo tanti centri si ricresce')
  assert.equal(axisOf(1) === axisOf(2), false)
})

test('coltelli: due nello stesso punto si scontrano, un bersaglio pieno ne chiama un altro', () => {
  const plain = { speed: 0.25, wobble: 0, period: 3, start: 0, old: [], star: null, need: 3 }
  const data: KnivesData = { discs: Array.from({ length: 30 }, () => ({ ...plain, old: [] })) }
  const w = beginKnives()
  assert.equal(throwKnife(data, w, 0), true)
  assert.equal(throwKnife(data, w, 5), false, 'non si è ancora ricaricato')
  assert.equal(throwKnife(data, w, 60), true)
  throwKnife(data, w, 120)
  assert.deepEqual([w.disc, w.knives, w.stuck.length], [1, 3, 0])
  assert.equal(throwKnife(data, w, 130), false, 'il bersaglio sta cambiando')
  throwKnife(data, w, 300)
  throwKnife(data, w, 540)
  assert.equal(w.over, true, 'un giro dopo è lo stesso punto')
  for (let i = 0; i < 20; i++) {
    const real = knivesRules.generate()
    for (const disc of real.discs) assert.ok(angleAt(disc, 777) >= 0 && angleAt(disc, 777) <= 1)
    const end = knivesRules.count(real, aimKnives(real, 1.8, 20))!
    assert.ok(end.score >= 6, `con calma si riempie almeno il primo: ${end.score}`)
  }
  assert.ok(KNIVES_TICKS * TICK_MS < knivesRules.limitMs)
})

test('serpente: cresce mangiando, si ferma sul bordo e sulla coda', () => {
  const data: SnakeData = { sweets: Array<number>(80).fill(0) }
  const w = beginSnake(data)
  const long = w.body.length
  assert.equal(w.sweet, 0, 'la prima casella libera')
  w.sweet = ahead(w.body[0]!, w.dir)!
  stepSnake(data, w, null)
  assert.equal(w.eaten, 1)
  for (let i = 0; i < GROW; i++) stepSnake(data, w, null)
  assert.equal(w.body.length, long + GROW)
  stepSnake(data, w, 3)
  assert.equal(w.dir, 1, 'non si torna indietro di colpo')
  stepSnake(data, w, 2)
  stepSnake(data, w, 3)
  stepSnake(data, w, 0)
  assert.equal(w.over, 'coda')
  const straight = playSnake(data, { turns: [], steps: COLS - 4 })!
  assert.equal(straight.over, 'muro')
  assert.equal(playSnake(data, { turns: [], steps: COLS }), null, 'non si cammina dopo la fine')
  assert.equal(playSnake(data, { turns: [40 * 4], steps: 2 }), null, 'una curva mai fatta')
  assert.equal(ahead(cellOf(0, ROWS - 1), 2), null)
  // Un cerchio stretto con quattro caselle: la testa entra dove la coda sta uscendo.
  const circle = playSnake({ sweets: [0] }, { turns: [2, 4 + 3, 4 + 0, 4 + 1].map((t) => t), steps: 6 })
  assert.equal(circle?.over, null)
})

test('corda: si passa saltando in tempo, il margine si stringe e i giri si possono sempre fare', () => {
  for (let i = 0; i < 100; i++) {
    const data = ropeRules.generate()
    assert.equal(data.turns.length, TURNS)
    assert.ok(
      data.turns.every((gap) => gap > AIR),
      'c’è il tempo di toccare terra',
    )
    const end = playRope(
      data,
      aimRope(data, TURNS, () => 0),
    )!
    assert.equal(end.score, TURNS)
  }
  const data = ropeRules.generate()
  const [first] = passesOf(data)
  assert.equal(playRope(data, { jumps: [first! - 1] })!.score, 0, 'troppo tardi')
  assert.equal(playRope(data, { jumps: [first! - AIR] })!.score, 0, 'troppo presto')
  assert.equal(playRope(data, { jumps: [first! - 13] })!.score, 1)
  assert.equal(playRope(data, { jumps: [10, AIR - 1] }), null, 'in aria non si salta')
  assert.ok(edgeOf(100) > edgeOf(0) && clears(100, Math.round(AIR / 2)))
})

test('cronometro: conta la distanza dal tempo giusto, in più o in meno', () => {
  const data = { targets: [5_000, 3_000, 7_000] }
  assert.equal(missOf(5_000, 4_800), missOf(5_000, 5_200))
  assert.equal(stopwatchRules.count(data, { stops: [5_100, 2_950, 7_000] })!.score, 3 * WORST_MISS_MS - 150)
  assert.equal(stopwatchRules.count(data, { stops: [5_000] })!.score, WORST_MISS_MS, 'le prove saltate valgono lo sbaglio peggiore')
  assert.equal(stopwatchRules.count(data, { stops: [9_000] }), null, 'si ferma da solo prima')
  for (let i = 0; i < 50; i++) {
    const { targets } = stopwatchRules.generate()
    assert.ok(targets[0] === 5_000 && targets[1]! < 5_000 && targets[2]! > 5_000)
  }
})

test('palloncini: non si coprono, sbagliare costa, e il server controlla il tempo', () => {
  for (let i = 0; i < 100; i++) {
    const { spots } = orderRules.generate()
    assert.equal(spots.length, BALLOONS)
    // Sul telefono più piccolo il campo è largo 100 e alto circa 134, e un palloncino è largo 16.
    for (const [a, [x, y]] of spots.entries())
      for (const [x2, y2] of spots.slice(a + 1)) assert.ok(Math.hypot((x - x2) / 10, ((y - y2) * 134) / 1000) > 16)
  }
  assert.equal(orderTime({ popped: BALLOONS, wrong: 2, ms: 20_000 }), 20_000 + 2 * SLIP_MS)
  assert.equal(orderTime({ popped: 19, wrong: 0, ms: 20_000 }), ORDER_LIMIT_MS + LEFT_MS)
  const data = orderRules.generate()
  assert.equal(orderRules.count(data, { popped: BALLOONS, wrong: 0, ms: 500 }), null)
  assert.equal(orderRules.count(data, { popped: 0, wrong: 500, ms: ORDER_LIMIT_MS })!.score, 0)
  assert.equal(orderRules.stamp!(data, { popped: BALLOONS, wrong: 0, ms: 5_000 }, 30_000).ms, 26_000)
})

test('colori: la parola mente sempre, la domanda cambia ogni tanto, e di fila si guadagna di più', () => {
  const { cards } = inkRules.generate()
  assert.ok(cards.every((card) => cardOf(card).word !== cardOf(card).ink))
  assert.ok(
    cards.slice(0, 6).every((card) => !cardOf(card).read),
    'all’inizio solo l’inchiostro',
  )
  const reads = cards.filter((card) => cardOf(card).read).length / cards.length
  assert.ok(reads > 0.2 && reads < 0.5, `si legge ${reads}`)
  const data = { cards }
  const good = (n: number, gap = 500) => cards.slice(0, n).map((card, i) => (i ? gap * 4 : 0) + rightTint(card))
  assert.deepEqual([worthOf(0), worthOf(3), worthOf(4), worthOf(9)], [1, 1, 2, 3])
  assert.equal(readAnswers(data, { answers: good(12) })!.points, 4 + 5 * 2 + 3 * 3)
  const slip = [(rightTint(cards[0]!) + 1) % 4]
  assert.equal(readAnswers(data, { answers: [...slip, 200 * 4] }), null, 'durante la pausa non si può')
  assert.equal(readAnswers(data, { answers: [...slip, INK_STUN_MS * 4 + rightTint(cards[1]!)] })!.points, 1)
  assert.equal(readAnswers(data, { answers: [0, (INK_MS + 1) * 4] }), null)
})

test('rana: al centro tre punti, fuori si cade, e ogni ninfea si può centrare', () => {
  const still = { far: 55, r: 10, sway: 0, period: 100, from: 0 }
  const data: FrogData = { pads: [still, still, still] }
  const w = beginFrog()
  assert.equal(hop(data, w, 10, holdFor(55)).points, 3)
  assert.equal(hop(data, w, 10, holdFor(55) + 4).points, 2)
  assert.equal(hop(data, w, 10, holdFor(55) + 20).points, 0)
  assert.equal(w.over, true)
  assert.equal(playFrog(data, { jumps: [0, 1_000] }), null, 'non si salta dall’acqua')
  for (let i = 0; i < 50; i++) {
    const real = frogRules.generate()
    for (const pad of real.pads) assert.ok(Math.abs(driftOf(pad, 777)) + pad.r <= 48, 'sempre dentro lo schermo')
    const end = playFrog(
      real,
      aimFrog(real, () => 0, 10),
    )!
    assert.ok(end.tick >= FROG_TICKS || end.hops.length === real.pads.length, `si arriva in fondo: ${end.hops.length}`)
    assert.ok(end.neat > end.hops.length * 0.7)
    assert.ok((end.tick - SETTLE) * TICK_MS < frogRules.limitMs)
  }
})

test('intruso: uno per gruppo, sempre di più, e gli errori tolgono tempo', () => {
  for (let i = 0; i < 50; i++) {
    const { crowds } = oddRules.generate()
    crowds.forEach((crowd, n) => {
      assert.ok(crowd.spot < crowd.cols * crowd.rows)
      const before = crowds[n - 1]
      if (before) assert.ok(crowd.cols * crowd.rows >= before.cols * before.rows && crowd.big <= before.big && crowd.trait !== before.trait)
    })
  }
  const data = oddRules.generate()
  const [a, b] = data.crowds as [(typeof data.crowds)[0], (typeof data.crowds)[0]]
  const wrong = (b.spot + 1) % 6
  assert.deepEqual(readTouches(data, { touches: [a.spot, 50_000 + wrong, 50_000 + b.spot] }), {
    found: 2,
    wrong: 1,
    last: 1_000,
    left: ODD_MS - 1_000 - ODD_SLIP_MS,
  })
  assert.equal(readTouches(data, { touches: [a.spot, ODD_MS * 100 + 100 + b.spot] }), null, 'oltre il tempo')
  assert.equal(readTouches(data, { touches: [99] }), null, 'una casella che non c’è')
})

test('misura: lo sbaglio è in percentuale, e tutto sta nel foglio', () => {
  assert.equal(missBy({ kind: 'riga', a: 500, b: 0, turn: 0 }, [450, 0]), 10)
  assert.equal(missBy({ kind: 'rettangolo', a: 500, b: 200, turn: 0 }, [500, 240]), 10)
  assert.equal(missBy({ kind: 'cerchio', a: 300, b: 0, turn: 0 }, [900, 0]), 100)
  for (let i = 0; i < 100; i++) {
    const data = measureRules.generate()
    assert.ok(data.marks.every(({ a, b }) => a > 0 && a < SHEET * 0.85 && b < SHEET * 0.85))
    assert.equal(measureRules.count(data, { sizes: data.marks.map(({ a, b }) => [a, b]) })!.score, 10_000)
  }
})

test('ghiaccio: fermi si cade subito, riportandolo al centro resta su, e al centro vale doppio', () => {
  for (let i = 0; i < 20; i++) {
    const data = iceRules.generate()
    const idle = playIce(data, { tilt: [] })!
    const good = followIce(data, 1.6, 1.1)
    const end = playIce(data, good)!
    assert.ok(idle.tick <= 240 && end.tick > idle.tick * 5, `${idle.tick} ${end.tick}`)
    assert.ok(JSON.stringify({ move: good }).length < 9_500, 'la mossa sta in una richiesta')
  }
  const data = iceRules.generate()
  const { tilt } = followIce(data, 1.3, 0.25)
  if (playIce(data, { tilt })!.tick < 5_000) assert.equal(playIce(data, { tilt: [...tilt, 0, 0] }), null, 'non si gioca dopo la caduta')
  assert.equal(playIce(data, { tilt: [100, 100] }), null, 'il dito non esce dallo schermo')
  assert.equal(icePoints({ ...playIce(data, { tilt: [] })!, tick: 60, heart: 60 }), 20)
  assert.ok(HEART < 1)
})

test('mosca: si prende dov’è, le farfalle e i tocchi a vuoto costano', () => {
  for (let i = 0; i < 20; i++) {
    const data = flyRules.generate()
    const w = beginFly()
    assert.equal(swat(data, w, placeOn(data.path, w.fly)), 'mosca')
    assert.equal(w.points, 10)
    assert.notEqual(swat(data, w, placeOn(data.path, w.fly)), 'mosca', 'la prossima non è ancora arrivata')
    assert.equal(w.points, 5)
    while (w.tick < FLUTTERS[0]!) stepFly(data, w)
    w.away = 5
    assert.equal(swat(data, w, placeOn(data.flutters[0]!, w.flutters[0]!)), 'farfalla')
    assert.equal(w.points, 0, 'mai sotto zero')
    while (!w.over) {
      stepFly(data, w)
      const [x, y] = placeOn(data.path, w.fly)
      assert.ok(x > 0 && x < 100 && y > 0 && y < TALL, `fuori dal campo: ${x} ${y}`)
    }
    const good = aimFly(data, 40, () => 0)
    assert.ok(playFly(data, good)!.caught >= 20)
  }
  const data = flyRules.generate()
  assert.equal(
    playFly(data, {
      taps: [
        [0, 1, 1],
        [2, 1, 1],
      ],
    }),
    null,
    'due tocchi attaccati',
  )
  assert.equal(playFly(data, { taps: [[FLY_TICKS, 1, 1]] }), null, 'a tempo scaduto')
  assert.ok(CATCH > 8)
})

test('quanti: niente si copre, e il numero esatto ha il premio', () => {
  for (let i = 0; i < 100; i++) {
    const { heaps } = howmanyRules.generate()
    heaps.forEach(({ spots }, n) => {
      assert.ok(spots.length >= RANGES[n]![0] && spots.length <= RANGES[n]![1])
      for (const [a, [x, y]] of spots.entries()) {
        assert.ok(x >= 6 && x <= TRAY - 6 && y >= 6 && y <= TRAY - 6)
        for (const [x2, y2] of spots.slice(a + 1)) assert.ok(Math.hypot(x - x2, y - y2) >= THING * 0.95)
      }
    })
  }
  assert.equal(heapPoints(10, 10), 100 + EXACT_POINTS)
  assert.equal(heapPoints(40, 38), 85)
  assert.equal(heapPoints(10, 30), 0)
  assert.equal(howmanyRules.count(howmanyRules.generate(), { guesses: [] })!.score, 0)
})

test('gonfia: si alterna, la stessa pompa perde aria, al terzo scoppio si ferma', () => {
  const data = { needs: [3, 4] }
  const presses = (sides: number[], gap = 100) => ({ presses: sides.map((side, i) => (i ? gap * 2 : 0) + side) })
  assert.deepEqual(playInflate(data, presses([0, 1, 0, 1, 0, 1, 0]))!.pops, [200, 600])
  const leaky = playInflate(data, presses([0, 1, 1]))!
  assert.equal(leaky.air, Math.max(0, 2 - LEAK))
  assert.equal(leaky.slips, 1)
  assert.equal(playInflate(data, presses([0, 1, 0, 1, 0, 1, 0, 1])), null, 'finita è finita')
  assert.equal(playInflate(data, presses([0, 1], 10)), null, 'troppo svelto')
  assert.equal(inflateTime(data, playInflate(data, presses([0, 1]))!), INFLATE_MS + 5 * 375)
  const real = inflateRules.generate()
  assert.equal(inflateRules.count(real, { presses: [] })!.score, 0)
  const longest = { presses: Array.from({ length: 1_500 }, (_, i) => (i ? 80 : 0) + (i % 2)) }
  assert.ok(JSON.stringify({ move: longest }).length < 9_500)
})

test('polarità: le buone vogliono il loro colore, quelle con le spine l’altro', () => {
  // Blu buona, rossa con le spine (vuole il blu), rossa buona.
  const data = { sparks: [1, 2, 0, 0] }
  const second = ARRIVALS[1]!
  assert.equal(playSparks(data, { flips: [] })!.next, 0, 'il magnete parte rosso')
  assert.equal(playSparks(data, { flips: [20] })!.next, 2)
  assert.equal(playSparks(data, { flips: [20, second + 10 - 20] })!.next, 4)
  assert.equal(playSparks(data, { flips: [ARRIVALS[0]! + 3] }), null, 'troppo tardi: è già finita')
  assert.equal(playSparks(data, { flips: [ARRIVALS[0]! + 1] })!.next, 2, 'un pelo di ritardo vale')
  assert.equal(playSparks(data, { flips: [20, FLIP_GAP - 1] }), null, 'due tocchi attaccati')
  const tapping = beginSparks()
  const real = sparksRules.generate()
  while (!tapping.over) {
    stepSparks(real, tapping)
    if (tapping.tick % FLIP_GAP === 0) flipPole(tapping)
  }
  assert.ok(tapping.next < 45, `battere a caso non serve: ${tapping.next}`)
  for (let i = 0; i < 50; i++) {
    const { sparks } = sparksRules.generate()
    assert.ok(sparks.slice(0, CALM).every((spark) => !spiky(spark)) && spiky(sparks[CALM]!), 'le spine arrivano dopo')
    assert.equal(playSparks({ sparks }, aimSparks({ sparks }, 30))!.next, 30)
  }
})

test('pollaio: il conto torna sempre, dentro ce ne stanno, e sulla stessa porta non si coprono', () => {
  for (let i = 0; i < 200; i++) {
    const data = coopRules.generate()
    assert.equal(data.turns.length, COOP_TURNS)
    data.turns.forEach((turn, n) => {
      let inside = 0
      for (const { walk, at } of turn.hens) {
        if (walk === 'affaccia' || walk === 'esce') assert.ok(inside > 0, 'esce solo chi c’è')
        inside += walk === 'entra' ? 1 : walk === 'esce' ? -1 : 0
        assert.ok(inside >= 0 && inside <= ROOM && Number.isInteger(at) && at < turn.ticks)
      }
      assert.equal(insideOf(turn), inside)
      assert.ok(inside >= 1, 'alla fine ne resta almeno una')
      for (const door of [0, 1]) {
        const times = turn.hens.filter((hen) => hen.door === door).map((hen) => hen.at)
        times.slice(1).forEach((at, k) => assert.ok((at - times[k]!) * paceOf(n) >= HEN * 0.98, 'una gallina di distanza'))
      }
    })
    assert.ok(coopRules.lasts(data, { guesses: data.turns.map(insideOf) }) + COOP_TURNS * 5_000 < coopRules.limitMs)
  }
  const data = coopRules.generate()
  const right = data.turns.map(insideOf)
  assert.deepEqual(coopRules.count(data, { guesses: right.slice(0, 3) }), { score: 3, tiebreak: 0 })
  assert.deepEqual(coopRules.count(data, { guesses: [right[0]!, right[1]! - 1] }), { score: 1, tiebreak: -1 })
  assert.equal(coopRules.count(data, { guesses: [right[0]! - 1, right[1]!] }), null, 'dopo uno sbaglio non si risponde più')
})

test('cerchio: più è tondo e chiuso più vale, e i trucchi no', () => {
  const score = (stroke: Spot[]) => markOf(stroke)!.score
  assert.ok(score(wobbly(0, 0)) > 9_900)
  assert.ok(score(wobbly(0.02, 0)) > score(wobbly(0.06, 0)))
  assert.ok(score(wobbly(0.02, 0)) > score(wobbly(0.02, 0.6)), 'chiuderlo conta')
  assert.ok(score(wobbly(0, Math.PI * 1.1)) < 1_500, 'mezzo cerchio non è un cerchio')
  const far = wobbly(0, 0).map(([x, y]): Spot => [x + 300, y - 200])
  assert.ok(Math.abs(score(far) - score(wobbly(0, 0))) <= 2, 'dove sta non conta')
  assert.equal(markOf([[500, 500]]), null)
  const tiny = wobbly(0, 0).map(([x, y]): Spot => [Math.round(500 + (x - 500) * 0.4), Math.round(500 + (y - 500) * 0.4)])
  assert.ok(300 * 0.4 < LEAST_RADIUS && markOf(tiny) === null, 'troppo piccolo')
  const square: Spot[] = [0, 1, 2, 3, 4].map((k) => [k % 4 === 0 || k === 3 ? 200 : 800, k === 2 || k === 3 ? 800 : 200])
  assert.ok(score(tidy(square)) < 7_000, `un quadrato: ${score(tidy(square))}`)
  const line: Spot[] = Array.from({ length: 80 }, (_, i) => [100 + i * 10, 300 + (i % 2)])
  assert.ok((markOf(line)?.score ?? 0) < 500)
  // Due giri uno sull'altro valgono meno di uno.
  assert.ok(score(tidy([...wobbly(0, 0), ...wobbly(0, 0)])) < 8_100)
  // Andare piano o svelti non cambia: contano i punti a distanza uguale.
  const raw = Array.from({ length: 400 }, (_, i): Spot => [500 + 300 * Math.cos(i / 63.6), 500 + 300 * Math.sin(i / 63.6)])
  assert.ok(tidy(raw).length <= POINTS && Math.abs(score(tidy(raw)) - score(tidy(raw.filter((_, i) => i % 4 === 0)))) < 150)
  assert.deepEqual(circleRules.count({ draws: 3 }, { strokes: [] }), { score: 0, tiebreak: 0 })
  assert.equal(circleRules.count({ draws: 3 }, { strokes: [tiny] }), null)
})

test('lampadine: un tocco, due tocchi, tenere premuto; e tutte accese è finita', () => {
  // Una gialla, una rosa, una azzurra, tutte nella prima casella spenta.
  const data = { bulbs: [0, 1, 2, ...Array<number>(60).fill(0)] }
  const w = beginBulbs()
  const until = (n: number) => {
    while (w.next < n) stepBulbs(data, w)
  }
  until(1)
  assert.equal(pressBulb(w, 0), 'spenta')
  assert.equal(pressBulb(w, 0), null, 'appena spenta non si riaccende')
  until(2)
  assert.equal(pressBulb(w, 0), 'mezza')
  assert.equal(pressBulb(w, 0), 'spenta')
  until(3)
  assert.equal(pressBulb(w, 0), 'tieni')
  for (let i = 0; i < HOLD - 1; i++) stepBulbs(data, w)
  assert.equal(w.cells[0]!.on, true)
  assert.equal(releaseBulb(w, 0), true)
  for (let i = 0; i < 5; i++) stepBulbs(data, w)
  assert.equal(w.cells[0]!.on, true, 'lasciata troppo presto')
  pressBulb(w, 0)
  for (let i = 0; i < HOLD; i++) stepBulbs(data, w)
  assert.deepEqual([w.cells[0]!.on, w.off], [false, 3])
  const off = w.off
  assert.equal(pressBulb(w, CELLS - 1), 'sbaglio')
  assert.equal(pressBulb(w, CELLS - 1), 'spenta')
  assert.equal(w.off, off, 'accenderle e spegnerle non dà punti')
  assert.ok(REST < HOLD)
  while (!w.over) stepBulbs(data, w)
  assert.equal(w.lit, CELLS)
  assert.equal(playBulbs(data, { hands: [codeOf(5, 0, true)] }), null, 'un dito mai appoggiato')
  for (let i = 0; i < 20; i++) {
    const real = bulbsRules.generate()
    assert.ok(
      real.bulbs.slice(0, PINK_FROM).every((code) => code % 3 === 0) &&
        real.bulbs[PINK_FROM]! % 3 === 1 &&
        real.bulbs[BLUE_FROM]! % 3 === 2,
    )
    const best = aimBulbs(real, 7)
    assert.ok(playBulbs(real, best)!.off > 100 && JSON.stringify({ move: best }).length < 9_500)
  }
})

test('uova: buone nel cestino, marce per terra, a molla dopo il salto', () => {
  const drop = (kind: EggKind, nest = 2) => ({ eggs: [{ nest, kind, ...(kind === SPRING && { hops: [80, -80] }) }] })
  const still = (kind: EggKind, nest?: number) => {
    const data = drop(kind, nest)
    const w = beginEggs()
    while (w.tick < 1_500) stepEggs(data, w, 50)
    return [w.points, LIVES - w.lives]
  }
  assert.deepEqual(
    [still(WHITE), still(GOLD), still(ROTTEN)],
    [
      [1, 0],
      [3, 0],
      [0, 1],
    ],
  )
  assert.deepEqual(
    [still(WHITE, 0), still(ROTTEN, 0)],
    [
      [0, 1],
      [0, 0],
    ],
  )
  assert.deepEqual(still(SPRING, 0), [2, 0], 'dopo il salto arriva fin nel cestino')
  const seen: string[] = []
  const data = drop(SPRING, 0)
  const w = beginEggs()
  while (w.tick < 1_500) for (const { what, egg } of stepEggs(data, w, 90)) seen.push(`${what}${egg.x > 0 && egg.x < 100 ? '' : ' fuori'}`)
  assert.deepEqual(seen, ['salto', 'salto', 'rotto'])
  assert.equal(playEggs(data, { slide: [80] }), null, 'il cestino non esce')
  let far = 0
  for (let i = 0; i < 20; i++) {
    const real = eggsRules.generate()
    assert.ok(real.eggs.slice(0, 5).every(({ kind }) => kind === WHITE))
    const good = real.eggs.map((egg, n) => ({ ...egg, n })).filter(({ kind }) => kind !== ROTTEN)
    good.slice(1).forEach((egg, k) => {
      const before = good[k]!
      assert.ok(Math.abs(NESTS[egg.nest]! - NESTS[before.nest]!) <= (DROPS[egg.n]! - DROPS[before.n]!) * 2.4, 'ci si arriva')
    })
    const quick = aimEggs(real, 3, 2)
    if (playEggs(real, quick)!.points > 40) far++
    assert.ok(JSON.stringify({ move: quick }).length < 9_500 && quick.slide.length * EGG_READ <= 6_000)
  }
  assert.ok(far >= 12, `chi è svelto va lontano: ${far} volte su 20`)
})
