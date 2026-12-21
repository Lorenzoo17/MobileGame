import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gelatoGame } from '../server/games/gelato.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableGelato,
  countGelato,
  CUSTOMERS,
  EXIT_TICKS,
  gelatoAccuracy,
  gelatoMoveSchema,
  GELATO_LIMIT_MS,
  generateGelatoData,
  INGREDIENT_POINTS,
  INGREDIENTS,
  LIVES,
  matching,
  OPENING,
  ORDER_POINTS,
  PLACES,
  playGelato,
  RELIEF,
  replay,
  SPEED_POINTS,
  SPLAT_TICKS,
  step,
  tap,
  TICK_MS,
  type Customer,
  type GelatoData,
  type Shop,
} from '../shared/gelato.ts'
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

const customer = (order: number[], more: Partial<Customer> = {}): Customer => ({ order, gap: 10, patience: 600, crowd: 3, ...more })
const shopOf = (...customers: Customer[]): GelatoData => ({ customers })
const wait = (data: GelatoData, shop: Shop, ticks: number) => {
  for (let i = 0; i < ticks; i++) shop = step(data, shop)
  return shop
}

test('i clienti: ordini fattibili, sempre più lunghi e con meno pazienza, mai due uguali vicini', () => {
  for (let i = 0; i < 20; i++) {
    const { customers } = generateGelatoData(seeded(i))
    assert.equal(customers.length, CUSTOMERS)
    customers.forEach((c, n) => {
      assert.ok(c.order.length >= 2 && c.order.length <= 5 && c.order.every((x) => x >= 0 && x < INGREDIENTS.length))
      // Panna e ciliegina solo in cima, la ciliegina per ultima.
      assert.deepEqual(
        [...c.order].sort((a, b) => Math.max(a, 5) - Math.max(b, 5)),
        c.order,
      )
      for (const other of customers.slice(Math.max(0, n - PLACES), n)) assert.notDeepEqual(c.order, other.order)
    })
    assert.ok(customers[0]!.order.length <= 3 && customers[0]!.crowd <= 2 && customers[40]!.crowd === PLACES)
    assert.ok(customers[100]!.patience < customers[50]!.patience && customers[50]!.patience < customers[20]!.patience)
  }
})

test('il cono finito va a chi l’ha chiesto, e in fretta vale di più', () => {
  const data = shopOf(customer([0, 1]), customer([0, 2], { gap: 5 }), customer([3, 3]))
  let shop = wait(data, OPENING, 8)
  assert.equal(shop.queue.length, 2)
  shop = tap(data, shop, 0)!
  assert.equal(matching(data, shop).length, 2, 'per ora va bene a tutti e due')
  shop = tap(data, shop, 2)!
  assert.deepEqual([shop.served, shop.hand, shop.queue.map((w) => w.n)], [1, [], [0]])
  const fast = shop.score
  assert.ok(fast > ORDER_POINTS + 2 * INGREDIENT_POINTS && fast <= ORDER_POINTS + 2 * INGREDIENT_POINTS + SPEED_POINTS)
  shop = wait(data, shop, 400)
  shop = tap(data, tap(data, shop, 0)!, 1)!
  assert.ok(shop.score - fast < fast)
})

test('un gusto sbagliato fa cadere il cono, e per un attimo non si tocca niente', () => {
  const data = shopOf(customer([0, 1, 2]))
  let shop = wait(data, OPENING, 3)
  shop = tap(data, tap(data, shop, 0)!, 5)!
  assert.deepEqual([shop.hand, shop.mistakes, shop.splat?.cone, shop.score], [[], 1, [0, 5], 0])
  assert.equal(tap(data, shop, 0), null)
  assert.ok(tap(data, wait(data, shop, SPLAT_TICKS), 0))
})

test('chi aspetta troppo se ne va, il suo cono si butta, e al terzo perso si chiude', () => {
  const quick = { patience: 100 }
  const data = shopOf(customer([0, 1], quick), customer([2, 2], quick), customer([3, 4], quick), customer([1, 1]))
  let shop = wait(data, OPENING, 5)
  shop = tap(data, shop, 0)!
  shop = wait(data, shop, 100)
  assert.deepEqual([shop.lost, shop.hand, shop.over], [1, [], false])
  shop = wait(data, shop, 300)
  assert.deepEqual([shop.lost, shop.over, shop.mistakes], [LIVES, true, 0])
  assert.equal(tap(data, shop, 1), null)
  assert.equal(replay(data, { taps: [[2000, 0]] }), null, 'un tocco a negozio chiuso')
})

test('mai più clienti dei posti, uno per posto, e chi esce ha il tempo di uscire', () => {
  const data = generateGelatoData(seeded(4))
  let shop = OPENING
  while (!shop.over) {
    shop = step(data, shop)
    assert.ok(shop.queue.length <= PLACES)
    assert.equal(new Set(shop.queue.map((w) => w.place)).size, shop.queue.length)
    for (const w of shop.queue) for (const g of shop.gone) if (g.place === w.place) assert.ok(w.since >= g.at + EXIT_TICKS)
  }
  assert.equal(shop.lost, LIVES)
})

test('chi è più svelto e preciso fa più punti', () => {
  const random = seeded(9)
  const total = [
    { read: 1.2, pace: 0.7, slip: 0.05 },
    { read: 0.7, pace: 0.45, slip: 0.02 },
    { read: 0.4, pace: 0.27 },
  ].map((skill) => {
    let sum = 0
    for (let i = 0; i < 6; i++) {
      const data = generateGelatoData(random)
      const end = replay(data, playGelato(data, { ...skill, random }))!
      assert.equal(end.lost, LIVES)
      assert.ok(end.tick * TICK_MS < GELATO_LIMIT_MS)
      sum += end.score
    }
    return sum
  })
  assert.deepEqual(
    [...total].sort((a, b) => a - b),
    total,
  )
  assert.deepEqual([gelatoAccuracy(0), gelatoAccuracy(4200)], [0, 100])
})

test('quando se ne va un cliente gli altri riprendono un po’ di pazienza, mai più di quella piena', () => {
  const data = shopOf(customer([0, 1], { patience: 100 }), customer([2, 2], { patience: 200 }), customer([3, 4], { patience: 1000 }))
  let shop = wait(data, OPENING, 100)
  const before = shop.queue.find((w) => w.n === 1)!.until
  shop = wait(data, shop, 1)
  assert.equal(shop.lost, 1)
  assert.equal(shop.queue.find((w) => w.n === 1)!.until, before + Math.round(200 * RELIEF))
  assert.equal(shop.queue.find((w) => w.n === 2)!.until, shop.tick + 1000)
})

test('la difficoltà sale senza scalini: la pazienza che avanza cala piano, e l’inizio è svelto', () => {
  const random = seeded(21)
  const blocks: number[][] = []
  let tenth = 0
  for (let i = 0; i < 40; i++) {
    const data = generateGelatoData(random)
    const end = replay(data, playGelato(data, { read: 0.8, pace: 0.5, slip: 0.03, random }))!
    tenth += (end.gone[9]!.at * TICK_MS) / 1000 / 40
    for (const g of end.gone) {
      const speed = g.points ? g.points - ORDER_POINTS - INGREDIENT_POINTS * data.customers[g.n]!.order.length : 0
      ;(blocks[Math.floor(g.n / 5)] ??= []).push(speed / SPEED_POINTS)
    }
  }
  const means = blocks.filter((b) => b.length >= 30).map((b) => b.reduce((x, y) => x + y, 0) / b.length)
  assert.ok(means.length >= 7)
  means.slice(1).forEach((m, i) => assert.ok(means[i]! - m < 0.17, `scalino dopo il cliente ${(i + 1) * 5}: ${means.join(' ')}`))
  assert.ok(tenth < 18, `${tenth}`)
})

test('a parità di punti vince chi ha fatto cadere meno coni; i tocchi strani non passano', () => {
  const data = shopOf(customer([0, 1]))
  const clean = countGelato(data, { taps: [] })!
  const messy = countGelato(data, { taps: [[5, 4]] })!
  assert.ok(clean.score === messy.score && clean.tiebreak > messy.tiebreak)
  for (const taps of [[[-1, 0]], [[0.5, 0]], [[1, 8]], [[1]], [[1, 0, 0]]])
    assert.equal(gelatoMoveSchema.safeParse({ taps }).success, false)
})

test('in gara: un turno solo, e la giornata la rifà il server', async () => {
  const s = await setup({ games: [gelatoGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<GelatoData>
  assert.deepEqual([challenge.game.id, challenge.data], ['gelati', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as GelatoData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<GelatoData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, GELATO_LIMIT_MS])
  const move = playGelato(data, { stop: 10 })
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'dieci gelati in un istante')
  assert.equal(acceptableGelato(data, move, 0), false)
  s.clock.advance(Math.ceil(replay(data, move)!.tick * TICK_MS))
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<GelatoData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ taps: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<GelatoData>
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.score]),
    [
      ['vale', countGelato(data, move)!.score],
      ['luca', 0],
    ],
  )
})
