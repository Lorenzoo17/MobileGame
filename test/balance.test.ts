import assert from 'node:assert/strict'
import { test } from 'node:test'
import { balanceGame } from '../server/games/balance.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableBalance,
  BALANCE_LIMIT_MS,
  balanceAccuracy,
  balanceMoveSchema,
  begin,
  bonusOf,
  countBalance,
  FALL,
  generateBalanceData,
  LENGTH,
  LOAD_KINDS,
  loadsAt,
  MAX_PRESSES,
  playBalance,
  pointsOf,
  ropeAt,
  SPEED,
  step,
  swayAt,
  TICK_MS,
  TOWER,
  walk,
  windAt,
  type BalanceData,
  type World,
} from '../shared/balance.ts'
import { setup } from './setup.ts'

/** Corde ferme e senza vento, se non si chiede altro. */
const ropes = (more: Partial<BalanceData> = {}): BalanceData => ({
  ropes: [
    [5, 45, 0, 180, 0],
    [50, 1_200, 0, 180, 0],
  ],
  gusts: [],
  loads: [],
  ...more,
})
/** Va avanti fino a metres, senza toccare. */
const until = (data: BalanceData, w: World, metres: number) => {
  while (w.x < metres && !w.over) step(data, w)
  return w
}
/** Un caso che si può ripetere. */
const seeded = (seed: number) => () => {
  seed = (seed * 16_807) % 2_147_483_647
  return seed / 2_147_483_647
}

test('si cammina da soli, e toccando si pende da quella parte', () => {
  const data = ropes()
  const still = until(data, begin(), 20)
  assert.deepEqual([still.lean, still.over], [0, null], 'senza vento e senza toccare si resta dritti')
  for (const [side, sign] of [
    [1, -1],
    [2, 1],
  ] as const) {
    const w = until(data, begin(), 6)
    step(data, w, side)
    step(data, w, 0)
    until(data, w, 7)
    assert.equal(Math.sign(w.lean), sign)
    assert.equal(until(data, w, 45).over, 'rete', 'e se non si rimedia si cade')
    assert.ok(Math.abs(w.lean) >= FALL)
  }
})

test('chi tiene premuto spinge di più di chi dà un tocco', () => {
  const data = ropes()
  const [tap, hold] = [until(data, begin(), 6), until(data, begin(), 6)]
  step(data, tap, 2)
  step(data, tap, 0)
  step(data, hold, 2)
  for (let i = 0; i < 15; i++) step(data, hold)
  while (tap.tick < hold.tick) step(data, tap)
  assert.ok(hold.lean > tap.lean * 1.5)
})

test('il vento spinge dalla sua parte, e le cose tirano giù il loro lato: i palloncini lo tirano su', () => {
  const windy = until(ropes({ gusts: [[8, 12, -1]] }), begin(), 11)
  assert.ok(windy.lean < -0.02)
  const lean = (kind: (typeof LOAD_KINDS)[number], weight: number) => until(ropes({ loads: [[8, 16, 1, kind, weight]] }), begin(), 11).lean
  assert.ok(lean('gattino', 0.5) > 0.02)
  assert.ok(lean('palloncini', -0.5) < -0.02)
  assert.equal(windAt(ropes({ gusts: [[8, 12, -1]] }), 13), 0)
  assert.equal(loadsAt(ropes({ loads: [[8, 16, 1, 'gattino', 0.5]] }), 16).length, 0)
})

test('sulla torre ci si raddrizza', () => {
  const data = ropes()
  const w = until(data, begin(), 44.5)
  w.lean = 0.5
  until(data, w, 49)
  assert.equal(w.over, null)
  assert.ok(Math.abs(w.lean) < 0.01)
  assert.equal(ropeAt(data, w.x), -1)
})

test('da dritti i metri valgono il doppio, di corsa anche, ma di corsa si cade prima', () => {
  const data = ropes()
  const w = until(data, begin(), 6)
  assert.equal(bonusOf(data, w), 2)
  w.lean = 0.4
  assert.equal(bonusOf(data, w), 1)
  w.running = true
  assert.equal(bonusOf(data, w), 2)
  w.lean = 0
  assert.equal(bonusOf(data, w), 4)
  assert.equal(bonusOf(data, { ...w, x: 2 }), 1, 'sulla torre no')
  const fallsAfter = (running: boolean) => {
    const it = { ...until(data, begin(), 6), lean: 0.1, running }
    const from = it.tick
    until(data, it, 1_000)
    return it.tick - from
  }
  assert.ok(fallsAfter(true) < fallsAfter(false) * 0.8)
  const fast = until(data, begin(), 6)
  const before = fast.x
  step(data, fast, 3)
  assert.ok(Math.abs(fast.x - before - SPEED.run / 60) < 1e-9)
})

test('le corde del giorno: sempre più ballerine, con tutte le sorprese, e si può andare lontano', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const data = generateBalanceData(seeded(seed * 7_919))
    assert.equal(data.ropes[0]![0], TOWER)
    data.ropes.slice(1).forEach(([from, to, sway], i) => {
      const [, end, before] = data.ropes[i]!
      assert.ok(Math.abs(from - end - TOWER) < 0.011 && to > from && sway >= before)
    })
    for (const kind of LOAD_KINDS) assert.ok(data.loads.some((it) => it[3] === kind))
    const inside = (from: number, to: number) => data.ropes.some(([a, b]) => from >= a + 2 && to <= b)
    assert.ok(
      [...data.gusts, ...data.loads].every(([from, to]) => to > from && inside(from, to)),
      'mai sulle torri',
    )
    assert.ok(JSON.stringify(data).length < 9_000)
    for (const rope of data.ropes)
      assert.ok(Math.abs(swayAt(rope, rope[0], 40)) < Math.abs(rope[2]) * 0.36, 'vicino alle torri oscilla poco')
    assert.ok(walk(data, playBalance(data, 260))!.x > 200, `chi gioca bene va lontano (${seed})`)
    const nothing = countBalance(data, { presses: [] })!
    assert.ok(nothing.score < 60, `chi non tocca niente cade presto: ${nothing.score}`)
  }
})

test('anche camminando sempre si arriva in fondo prima che scada il tempo', () => {
  assert.ok((LENGTH / SPEED.walk) * 1000 < BALANCE_LIMIT_MS - 30_000)
})

test('la stessa camminata dà sempre gli stessi punti', () => {
  const data = generateBalanceData(seeded(77))
  const scores = [30, 90, 200].map((metres) => {
    const move = JSON.parse(JSON.stringify(playBalance(data, metres)))
    assert.ok(balanceMoveSchema.safeParse(move).success)
    assert.deepEqual(countBalance(data, move), countBalance(data, move))
    const end = walk(data, move)!
    assert.equal(end.over, 'rete')
    return pointsOf(end)
  })
  assert.deepEqual(
    scores,
    scores.toSorted((a, b) => a - b),
  )
  assert.deepEqual([balanceAccuracy(0), balanceAccuracy(99_999)], [0, 100])
})

test('comandi impossibili e camminate troppo svelte non passano', () => {
  const data = generateBalanceData(seeded(5))
  assert.equal(countBalance(data, { presses: [17, 2] }), null, 'due comandi nello stesso scatto')
  assert.equal(countBalance(data, { presses: [150_001] }), null, 'un comando dopo la fine')
  for (const presses of [[-1], [1.5], Array(MAX_PRESSES + 1).fill(5)]) assert.equal(balanceMoveSchema.safeParse({ presses }).success, false)
  assert.equal(balanceMoveSchema.safeParse({ presses: [], score: 9 }).success, false)
  // La mossa più lunga possibile deve entrare in quello che il server accetta.
  assert.ok(JSON.stringify({ move: { presses: Array(MAX_PRESSES).fill(1_203) } }).length < 10_000)
  const move = playBalance(data, 90)
  const ms = walk(data, move)!.tick * TICK_MS
  assert.deepEqual([acceptableBalance(data, move, ms / 2), acceptableBalance(data, move, ms)], [false, true])
})

test('in gara: un turno solo, e la camminata la rifà il server', async () => {
  const s = await setup({ games: [balanceGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<BalanceData>
  assert.deepEqual([challenge.game.id, challenge.data], ['equilibrio', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as BalanceData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<BalanceData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, BALANCE_LIMIT_MS])
  const move = playBalance(data, 120)
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'centoventi metri in un istante')
  s.clock.advance(Math.ceil(walk(data, move)!.tick * TICK_MS) + 500)
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<BalanceData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ presses: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<BalanceData>
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.score]),
    [
      ['vale', countBalance(data, move)!.score],
      ['luca', countBalance(data, { presses: [] })!.score],
    ],
  )
})
