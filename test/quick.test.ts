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
import { MIN_GAP_MS, PUMP_MS, tapsRules } from '../shared/quick/taps.ts'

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
  tocchi: tapsRules,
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
})

test('dita veloci: contano i tocchi nei dieci secondi, non quelli attaccati', () => {
  const data = tapsRules.generate()
  const taps = [0, ...Array<number>(80).fill(120)]
  assert.deepEqual(tapsRules.count(data, { taps }), { score: 81, tiebreak: -9_600 })
  assert.equal(tapsRules.count(data, { taps: [0, MIN_GAP_MS - 1] }), null)
  assert.equal(tapsRules.count(data, { taps: [0, PUMP_MS, MIN_GAP_MS] }), null, 'oltre il tempo')
  assert.equal(tapsRules.count(data, { taps: [50] }), null, 'il tempo parte dal primo tocco')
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
