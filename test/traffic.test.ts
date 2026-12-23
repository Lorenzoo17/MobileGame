import assert from 'node:assert/strict'
import { test } from 'node:test'
import { trafficGame } from '../server/games/traffic.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableTraffic,
  ARRIVALS,
  boxOf,
  carAt,
  countTraffic,
  flowOf,
  generateTrafficData,
  JAM,
  LANES,
  meanWaitMs,
  opening,
  playTraffic,
  replay,
  SIZES,
  step,
  tap,
  TICK_MS,
  TRAFFIC_LIMIT_MS,
  trafficAccuracy,
  trafficMoveSchema,
  type Arrival,
  type TrafficData,
  type World,
} from '../shared/traffic.ts'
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

const arrival = (lane: number, gap = 1, kind: Arrival['kind'] = 'auto'): Arrival => ({ lane, gap, kind })
const of = (...traffic: Arrival[]): TrafficData => ({ traffic })
const run = (data: TrafficData, world: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) world = step(data, world)
  return world
}

test('il traffico del giorno: arrivi su corsie giuste, ognuno nel suo posto, sempre più fitto', () => {
  for (let i = 0; i < 20; i++) {
    const { traffic } = generateTrafficData(seeded(i))
    assert.equal(traffic.length, ARRIVALS)
    for (const { gap, lane, kind } of traffic) {
      assert.ok(Number.isInteger(gap) && gap > 0 && LANES[lane])
      assert.equal(kind === 'trenino', lane === 4)
      assert.equal(kind === 'persona', lane > 4)
    }
    assert.ok(
      traffic.slice(0, 5).every((a) => a.lane === 0 || a.lane === 2),
      'si comincia con due corsie',
    )
    assert.ok(['bici', 'furgone', 'kart', 'trenino', 'persona'].every((kind) => traffic.slice(0, 120).some((a) => a.kind === kind)))
  }
  assert.ok(flowOf(0) > 0.5, 'l’inizio non è lento')
  for (const stuck of [0, 0.5, 0.999]) assert.equal(generateTrafficData(() => stuck).traffic.length, ARRIVALS)
})

test('un veicolo attraversa da solo e vale un punto, senza attesa', () => {
  const data = of(arrival(2))
  const free = Math.ceil((LANES[2]!.length + SIZES.auto.long) / SIZES.auto.speed)
  const world = run(data, opening(data), free + 4)
  assert.deepEqual([world.gone, world.cars, world.over], [[0], [], null])
  assert.ok(meanWaitMs(world) <= 3 * TICK_MS)
})

test('toccando si ferma in poco spazio, chi arriva dietro si mette in coda, e ritoccando riparte', () => {
  const data = of(arrival(2), arrival(2, 40, 'kart'))
  let world = run(data, opening(data), 40)
  world = tap(world, 0)!
  const from = world.cars[0]!.pos
  world = run(data, world, 80)
  const [first, second] = world.cars as [World['cars'][0], World['cars'][0]]
  assert.ok(first.v === 0 && first.pos - from < 400)
  assert.ok(second.v === 0 && first.pos - SIZES.auto.long - second.pos >= 200, 'non si toccano')
  assert.equal(second.held, false)
  world = run(data, tap(world, 0)!, 300)
  assert.deepEqual([world.gone, world.over], [[0, 1], null])
  assert.ok(meanWaitMs(world) > 1000, 'l’attesa si conta')
})

test('due veicoli che si incrociano si scontrano, e la partita finisce lì', () => {
  // Uno dal fondo del viale e uno da sinistra, in modo che arrivino insieme all'incrocio.
  const data = of(arrival(1), arrival(2, 100))
  const world = run(data, opening(data), 400)
  assert.deepEqual(world.over, { why: 'scontro', a: 0, b: 1 })
  assert.deepEqual(step(data, world), world)
  assert.equal(tap(world, 0), null)
  const [a, b] = world.cars.map(boxOf) as [ReturnType<typeof boxOf>, ReturnType<typeof boxOf>]
  assert.ok(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1)
  // Fermandone uno in tempo passano tutti e due.
  let safe = tap(run(data, opening(data), 110), 1)!
  safe = tap(run(data, safe, 120), 1)!
  assert.deepEqual(run(data, safe, 400).over, null)
})

test('i pedoni non si fermano: si scontra chi resta sulle strisce', () => {
  const data = of(arrival(1, 1, 'auto'), arrival(5, 1, 'persona'))
  let world = run(data, opening(data), 40)
  assert.equal(tap(world, 1), null)
  // Arrivato sulle strisce lo si ferma lì sopra.
  while (world.cars[0]!.pos < 9_700) world = step(data, world)
  world = run(data, tap(world, 0)!, 400)
  assert.deepEqual(world.over, { why: 'scontro', a: 0, b: 1 })
})

test('troppi in coda fuori da una strada: ingorgo', () => {
  const data = of(...Array.from({ length: 12 }, () => arrival(0, 30)))
  let world = run(data, opening(data), 60)
  world = tap(world, 0)!
  let most = 0
  while (!world.over && world.tick < 2_000) {
    most = Math.max(most, world.outside[0]!.length)
    world = step(data, world)
  }
  assert.deepEqual(world.over, { why: 'coda', lane: 0 })
  assert.equal(most, JAM - 1)
})

test('il dito prende il veicolo più vicino, anche se manca di poco, mai un pedone', () => {
  const data = of(arrival(0), arrival(5, 1, 'persona'))
  const world = run(data, opening(data), 60)
  const { x0, x1, y0, y1 } = boxOf(world.cars.find((c) => c.n === 0)!)
  assert.equal(carAt(world, (x0 + x1) / 2, (y0 + y1) / 2)?.n, 0)
  assert.equal(carAt(world, x1 + 700, y0)?.n, 0)
  assert.equal(carAt(world, x1 + 1_500, y0), null)
  const walker = boxOf(world.cars.find((c) => c.n === 1)!)
  assert.equal(carAt(world, walker.x0, walker.y0), null)
})

test('sulla stessa corsia nessuno sale mai sopra a un altro', () => {
  const data = generateTrafficData(seeded(4))
  const move = playTraffic(data)
  let world = opening(data)
  const taps = [...move.taps]
  let wait = taps[0]?.[0] ?? Infinity
  while (!world.over) {
    while (wait === 0) {
      world = tap(world, taps.shift()![1])!
      wait = taps[0]?.[0] ?? Infinity
    }
    world = step(data, world)
    wait--
    for (let lane = 0; lane < LANES.length; lane++) {
      const row = world.cars.filter((c) => c.lane === lane)
      row.slice(1).forEach((c, i) => assert.ok(row[i]!.pos - SIZES[row[i]!.kind].long - c.pos >= 200))
    }
  }
  assert.deepEqual(world, replay(data, move))
})

test('chi guarda meglio dura di più, nessuno dura per sempre, e senza toccare finisce subito', () => {
  const random = seeded(12)
  const songs = 8
  const means = [{ stop: 0 }, { pace: 1.1, sight: 1.4, slip: 0.15 }, { pace: 0.7, sight: 2, slip: 0.05 }, { pace: 0.35 }].map((skill) => {
    let sum = 0
    for (let i = 0; i < songs; i++) {
      const data = generateTrafficData(random)
      const end = replay(data, playTraffic(data, { ...skill, random }))!
      assert.ok(end.over && end.tick * TICK_MS < TRAFFIC_LIMIT_MS / 2)
      if (!skill.stop && skill.stop !== undefined) assert.ok(end.tick * TICK_MS < 45_000)
      sum += end.gone.length / songs
    }
    return sum
  })
  assert.deepEqual(
    [...means].sort((a, b) => a - b),
    means,
  )
  assert.deepEqual([trafficAccuracy(0), trafficAccuracy(150)], [0, 100])
})

test('a parità di veicoli vince chi li fa aspettare meno; i tocchi impossibili non passano', () => {
  const data = of(arrival(2))
  const quick = countTraffic(data, { taps: [] })!
  const slow = countTraffic(data, { taps: [[30, 0], [90, 0]] })! // prettier-ignore
  assert.ok(quick.score === 1 && slow.score === 1 && quick.tiebreak > slow.tiebreak)
  assert.equal(countTraffic(data, { taps: [[30, 7]] }), null, 'un veicolo che non c’è')
  assert.equal(countTraffic(data, { taps: [[1_000, 0]] }), null, 'uno già passato')
  for (const taps of [[[-1, 0]], [[0.5, 0]], [[1, -1]], [[1]], [[1, 0, 0]]])
    assert.equal(trafficMoveSchema.safeParse({ taps }).success, false)
})

test('in gara: un turno solo, e il traffico lo rifà il server', async () => {
  const s = await setup({ games: [trafficGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<TrafficData>
  assert.deepEqual([challenge.game.id, challenge.data], ['ingorgo', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as TrafficData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<TrafficData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, TRAFFIC_LIMIT_MS])
  const move = playTraffic(data)
  assert.ok(move.taps.length > 2)
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'tutto il traffico in un istante')
  assert.equal(acceptableTraffic(data, move, 0), false)
  s.clock.advance(Math.ceil(replay(data, move)!.tick * TICK_MS))
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<TrafficData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ taps: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<TrafficData>
  const scores = Object.fromEntries(seen.entries.map((e) => [e.player.name, e.score]))
  assert.deepEqual(scores, { vale: countTraffic(data, move)!.score, luca: countTraffic(data, { taps: [] })!.score })
})
