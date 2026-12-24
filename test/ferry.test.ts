import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ferryGame } from '../server/games/ferry.ts'
import type { ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableFerry,
  allRoutes,
  bestCoins,
  bestScore,
  checkRoute,
  coinsOf,
  countCoins,
  dataOf,
  FERRY_LIMIT_MS,
  ferryBest,
  ferryMoveSchema,
  goodRoutes,
  LEVELS,
  moveOf,
  NEXT_MS,
  opening,
  pathOf,
  playFerry,
  replay,
  routeOf,
  sail,
  sampleFerryMoves,
  START_MS,
  tapStop,
  type FerryData,
  type FerryLevel,
  type FerryMap,
  type FerryMove,
} from '../shared/ferry.ts'
import { crowdIsBest, generateFerryData, isInteresting, PLAN } from '../shared/ferryGenerator.ts'
import { setup } from './setup.ts'

/** Numeri a caso ma sempre gli stessi: le prove non cambiano da una volta all'altra. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const DAYS = Array.from({ length: 40 }, (_, i) => generateFerryData(seeded(i)))

/** La mappa esatta di pagina 7 del PDF. */
const PDF_MAP: FerryMap = {
  fuel: 6,
  start: 'porto',
  end: 'boa',
  stops: [
    { id: 'porto', name: 'Porto', passengers: 0, row: 0, column: 0 },
    { id: 'faro', name: 'Faro', passengers: 2, row: 1, column: -1 },
    { id: 'spiaggia', name: 'Spiaggia', passengers: 5, row: 1, column: 1 },
    { id: 'cantiere', name: 'Cantiere', passengers: 4, row: 2, column: -1 },
    { id: 'mercato', name: 'Mercato', passengers: 3, row: 2, column: 1 },
    { id: 'boa', name: 'Boa', passengers: 0, row: 3, column: 0 },
  ],
  links: [
    { from: 'porto', to: 'faro', cost: 1 },
    { from: 'porto', to: 'spiaggia', cost: 3 },
    { from: 'faro', to: 'cantiere', cost: 2 },
    { from: 'faro', to: 'mercato', cost: 1 },
    { from: 'spiaggia', to: 'cantiere', cost: 3 },
    { from: 'spiaggia', to: 'mercato', cost: 3 },
    { from: 'cantiere', to: 'boa', cost: 2 },
    { from: 'mercato', to: 'boa', cost: 2 },
  ],
}
const RICH = ['porto', 'faro', 'cantiere', 'boa'] // 6 passeggeri
const POOR = ['porto', 'faro', 'mercato', 'boa'] // 5 passeggeri

const level: FerryLevel = { ...PDF_MAP, limitMs: 20_000 }
const simple: FerryData = { levels: [level, level] }

test('soluzione del PDF: 5 di carburante, 6 passeggeri', () => {
  assert.deepEqual(checkRoute(PDF_MAP, RICH), { fuelUsed: 5, passengers: 6, arrived: true, valid: true })
  assert.equal(checkRoute(PDF_MAP, POOR).passengers, 5)
  assert.equal(bestScore(PDF_MAP), 6)
  assert.deepEqual(goodRoutes(PDF_MAP).map((one) => one.route), [RICH, POOR]) // prettier-ignore
})

test('rotte non valide', () => {
  const wrong = [
    [],
    ['porto'],
    ['porto', 'boa'],
    ['cantiere', 'boa'],
    ['porto', 'faro'],
    ['porto', 'faro', 'boh', 'boa'],
    ['porto', 'spiaggia', 'mercato', 'boa'],
    [...RICH, 'boa'],
    ['porto', 'faro', 'faro', 'cantiere', 'boa'],
  ]
  for (const route of wrong) assert.equal(checkRoute(PDF_MAP, route).valid, false, route.join('>'))
})

test('il tocco aggiunge, devia, torna indietro o viene rifiutato', () => {
  assert.deepEqual(tapStop(PDF_MAP, ['porto'], 'faro'), ['porto', 'faro'])
  assert.deepEqual(tapStop(PDF_MAP, ['porto', 'faro', 'mercato'], 'cantiere'), ['porto', 'faro', 'cantiere'])
  assert.deepEqual(tapStop(PDF_MAP, ['porto', 'faro', 'mercato'], 'porto'), ['porto'])
  assert.equal(tapStop(PDF_MAP, ['porto'], 'boa'), null)
})

test('ogni viaggio ha una scelta vera e una sola rotta migliore', () => {
  for (const { levels } of DAYS) {
    assert.equal(levels.length, LEVELS)
    for (const [n, one] of levels.entries()) {
      assert.ok(isInteresting(one), `viaggio ${n + 1}`)
      assert.equal(one.limitMs, PLAN[n]!.limitMs)
      assert.equal(allRoutes(one).length, [6, 12, 12, 18, 18][n])
      const good = goodRoutes(one)
      assert.ok(good[0]!.coins > good[1]!.coins)
      assert.equal(new Set(one.stops.map((s) => s.id)).size, one.stops.length)
      assert.deepEqual(routeOf(one, pathOf(one, good[0]!.route)), good[0]!.route)
    }
  }
  const saving = DAYS.flatMap((day) => day.levels).filter((one) => !crowdIsBest(one)).length
  assert.ok(saving >= DAYS.length / 2, `il carburante conta: ${saving} volte su ${DAYS.length * LEVELS}`)
})

test('anche con numeri a caso sfortunati ogni viaggio si può fare', () => {
  for (const x of [0, 0.5, 0.999]) for (const one of generateFerryData(() => x).levels) assert.ok(goodRoutes(one)[0]!.coins > 0)
})

test('la difficoltà sale piano: per ogni rotta c’è sempre un po’ meno tempo', () => {
  const each = DAYS[0]!.levels.map((one) => one.limitMs / allRoutes(one).length)
  for (let n = 1; n < LEVELS; n++) assert.ok(each[n]! < each[n - 1]! && each[n]! > each[n - 1]! * 0.7, `viaggio ${n + 1}`)
  const whole = DAYS[0]!.levels.reduce((sum, one) => sum + one.limitMs + NEXT_MS, START_MS)
  assert.ok(whole < 3 * 60_000 && whole + 30_000 < FERRY_LIMIT_MS, 'la partita più lunga sta nel tempo del turno')
})

test('i gettoni: dieci a passeggero, sette per ogni carburante che avanza', () => {
  assert.equal(coinsOf(PDF_MAP, RICH), 6 * 10 + 1 * 7)
  assert.equal(coinsOf(PDF_MAP, POOR), 5 * 10 + 2 * 7)
  assert.equal(coinsOf(PDF_MAP, ['porto', 'spiaggia', 'cantiere', 'boa']), 0, 'carburante finito')
  assert.equal(coinsOf(PDF_MAP, ['porto', 'faro']), 0, 'a metà strada')
})

test('si salpa con la rotta pronta; a tempo finito si parte con quella che c’è', () => {
  const play = opening(simple)
  assert.equal(sail(simple, play, 5_000, ['porto', 'faro']), null, 'a metà si aspetta')
  assert.equal(sail(simple, play, -1, RICH), null)
  assert.equal(sail(simple, play, 20_001, RICH), null, 'oltre il tempo')
  const next = sail(simple, play, 5_000, RICH)!
  assert.deepEqual([next.level, next.coins, next.start, next.over], [1, 67, START_MS + 5_000 + NEXT_MS, false])
  assert.equal(sail(simple, play, 20_000, RICH)!.coins, 67, 'pronta ma non salpata: vale lo stesso')
  const zero = sail(simple, next, 20_000, ['porto', 'faro'])!
  assert.deepEqual([zero.coins, zero.over, zero.trips[1]!.coins], [67, true, 0], 'il viaggio perso non toglie gli altri')
  assert.equal(sail(simple, zero, 0, RICH), null, 'finita')
})

test('a parità di gettoni vince chi ci ha messo meno, al millesimo', () => {
  const rich = pathOf(level, RICH)
  const both = (a: number, b: number) => countCoins(simple, { trips: [[a, rich], [b, rich]] })! // prettier-ignore
  assert.equal(both(5_000, 6_000).score, 134)
  assert.ok(both(5_000, 6_000).tiebreak > both(5_000, 6_001).tiebreak)
  assert.ok(both(20_000, 20_000).tiebreak > 0)
  assert.equal(countCoins(simple, { trips: [] })!.score, 0)
})

test('viaggi inventati o più veloci dell’orologio si rifiutano', () => {
  const rich = pathOf(level, RICH)
  const good: FerryMove = { trips: [[9_000, rich], [4_000, rich]] } // prettier-ignore
  const real = START_MS + 13_000 + NEXT_MS
  assert.ok(acceptableFerry(simple, good, real))
  assert.equal(acceptableFerry(simple, good, real - 1_600), false, 'troppo presto')
  for (const path of [[], [5], [99, 2, 4], [...rich, 5]]) {
    assert.equal(acceptableFerry(simple, { trips: [[0, path]] }, 60_000), false, path.join('>'))
  }
  const three = [0, 0, 0].map((ms): FerryMove['trips'][number] => [ms, rich])
  assert.equal(acceptableFerry(simple, { trips: three }, 60_000), false, 'più viaggi delle mappe')
  for (const bad of [{}, { trips: [[-1, []]] }, { trips: [[0, [1.5]]] }, { trips: [], score: 9 }]) {
    assert.equal(ferryMoveSchema.safeParse(bad).success, false)
  }
})

test('chi ragiona meglio fa di più, e due partite non finiscono mai pari', () => {
  const score = (skill: { look: number; slip: number }) => {
    const all = DAYS.map((data, i) => countCoins(data, playFerry(data, { ...skill, random: seeded(i + 100) }))!.score / bestCoins(data))
    return all.reduce((a, b) => a + b, 0) / all.length
  }
  const [good, normal, poor] = [score({ look: 1_700, slip: 0.05 }), score({ look: 2_600, slip: 0.1 }), score({ look: 6_000, slip: 0.3 })]
  assert.ok(good > normal && normal > poor && poor < 0.8, `${good} ${normal} ${poor}`)
  let same = 0
  DAYS.forEach((data, i) => {
    const [a, b] = [1, 2].map((k) => countCoins(data, playFerry(data, { random: seeded(i + k * 1000) }))!)
    if (a!.score === b!.score) same++
    assert.notDeepEqual(a, b, 'mai pari davvero')
  })
  assert.ok(same <= 6, `${same} volte gli stessi gettoni su 40`)
  assert.equal(countCoins(DAYS[0]!, sampleFerryMoves(DAYS[0]!)[0]!)!.score, bestCoins(DAYS[0]!))
})

test('le sfide di prima, con una mappa sola, si leggono ancora', () => {
  assert.deepEqual(ferryGame.evaluate(PDF_MAP, { route: RICH }), { score: 6, tiebreak: 1 })
  assert.equal(ferryGame.accuracy(PDF_MAP, { score: 6, tiebreak: 1 }, { route: RICH }), 100)
  assert.equal(ferryGame.evaluate(PDF_MAP, { route: ['porto', 'boa'] }), null)
  assert.equal(ferryGame.evaluate(simple, { route: RICH }), null, 'una rotta sola non vale nelle sfide nuove')
  const data = dataOf(PDF_MAP)
  const move = moveOf(PDF_MAP, { route: RICH })
  assert.deepEqual(routeOf(data.levels[0]!, move.trips[0]![1]), RICH)
  assert.equal(replay(data, move)!.trips[0]!.passengers, 6)
  assert.equal(ferryBest(PDF_MAP), 6, 'lì il massimo sono i passeggeri')
})

test('in gara: il server rifà i viaggi e conta i gettoni', async () => {
  const s = await setup({ games: [ferryGame] })
  const { people, group, base, today } = await s.groupOf('vale', 'luca')
  const [vale, luca] = people
  const { date } = await today()
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as FerryData
  const long = playFerry(data, { look: 1_300, random: seeded(1) })
  const short: FerryMove = { trips: long.trips.slice(0, 1) }
  await s.playRounds(vale!, group.id, [long])
  await s.playRounds(luca!, group.id, [short])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.score, e.tiebreak]),
    [long, short].map((move, i) => {
      const { score, tiebreak } = countCoins(data, move)!
      return [['vale', 'luca'][i], score, tiebreak]
    }),
  )
  assert.equal(seen.bestScore, bestCoins(data))
})
