import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gravityGame } from '../server/games/gravity.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableGravity,
  begin,
  BODY,
  CALM,
  CARPET_THICK,
  carpetY,
  COIN,
  countGravity,
  factorAt,
  generateGravityData,
  GRAVITY_LIMIT_MS,
  gravityAccuracy,
  gravityMoveSchema,
  HIGH,
  LENGTH,
  MAX_TAPS,
  plan,
  playGravity,
  pointsOf,
  race,
  step,
  TICK_MS,
  type GravityData,
  type World,
} from '../shared/gravity.ts'
import { setup } from './setup.ts'

const HALF = BODY.h / 2
const house = (more: Partial<GravityData> = {}): GravityData => ({
  spikes: [],
  carpets: [],
  portals: [],
  bubbles: [],
  coins: [],
  ...more,
})
/** Va avanti di tanti scatti; tocca subito, se serve. */
const run = (data: GravityData, w: World, ticks: number, tap = false) => {
  for (let i = 0; i < ticks && !w.over; i++) step(data, w, tap && i === 0)
  return w
}
/** Un caso che si può ripetere. */
const seeded = (seed: number) => () => {
  seed = (seed * 16_807) % 2_147_483_647
  return seed / 2_147_483_647
}

test('un tocco e si corre sul soffitto, un altro e si torna giù', () => {
  const data = house()
  const w = run(data, begin(), 10)
  assert.deepEqual([w.y, w.on], [HALF, 'muro'])
  run(data, w, 36, true)
  assert.deepEqual([w.y, w.on, w.down], [HIGH - HALF, 'muro', -1])
  run(data, w, 36, true)
  assert.deepEqual([w.y, w.on, w.down], [HALF, 'muro', 1])
})

test('si può toccare anche in volo, più volte di fila: si resta a mezz’aria', () => {
  const data = house()
  const w = run(data, begin(), 14, true)
  assert.equal(w.on, null)
  for (let i = 0; i < 12; i++) {
    run(data, w, 9, true)
    assert.equal(w.on, null, 'mai toccato terra')
    assert.ok(w.y > 1.5 && w.y < HIGH - 1.5, `a mezz'aria: ${w.y}`)
  }
})

test('la strada fatta non dipende da come si gioca', () => {
  const data = house({ portals: [[4, 1.35]] })
  const [still, busy] = [begin(), begin()]
  for (let i = 0; i < 200; i++) {
    step(data, still)
    step(data, busy, i % 13 === 0)
  }
  assert.equal(still.x, busy.x)
})

test('sulle spine è finita, da una parte e dall’altra', () => {
  const data = house({
    spikes: [
      [5, 6, 0, 0.95],
      [12, 13, 1, 0.95],
    ],
  })
  const low = race(data, { taps: [] })!
  assert.equal(low.over, 'spine')
  assert.ok(low.x > 4 && low.x < 6)
  const high = race(data, { taps: [5] })!
  assert.equal(high.over, 'spine')
  assert.ok(high.x > 11 && high.x < 13, 'passa le prime dal soffitto, poi trova le altre')
})

test('sui tappeti ci si appoggia da sopra e da sotto; di lato si sbatte', () => {
  const data = house({ carpets: [[3, 14, 6, 0, 120, 0]] })
  const under = run(data, begin(), 34)
  run(data, under, 20, true)
  assert.deepEqual([under.on, under.y], [0, 6 - CARPET_THICK / 2 - HALF], 'cadendo in su si ferma sotto')
  const over = run(data, begin(), 1)
  run(data, over, 45, true)
  assert.equal(over.on, 'muro')
  run(data, over, 20, true)
  assert.deepEqual([over.on, over.y], [0, 6 + CARPET_THICK / 2 + HALF], 'cadendo in giù si ferma sopra')
  while (typeof over.on === 'number') step(data, over)
  assert.ok(over.x > 13.9, 'finito il tappeto si cade')
  const ends = Array.from({ length: 30 }, (_, i) => race(house({ carpets: [[4, 14, 2, 0, 120, 0]] }), { taps: [i + 5] })!.over)
  assert.ok(ends.includes('tappeto') && ends.includes('arrivo'), 'preso di taglio si sbatte')
})

test('un tappeto che si muove porta con sé chi ci sta sopra', () => {
  const carpet: GravityData['carpets'][number] = [6, 40, 6, 1.5, 120, 0]
  const data = house({ carpets: [carpet] })
  const w = run(data, begin(), 1)
  run(data, w, 80, true)
  assert.equal(w.on, 'muro', 'prima sul soffitto')
  run(data, w, 30, true)
  assert.equal(w.on, 0)
  const heights = new Set<number>()
  for (let i = 0; i < 60; i++) {
    step(data, w)
    assert.equal(w.y, carpetY(carpet, w.tick) + CARPET_THICK / 2 + HALF)
    heights.add(Math.round(w.y))
  }
  assert.ok(heights.size > 2)
})

test('i portali cambiano la velocità, le bolle fanno galleggiare', () => {
  const data = house({
    portals: [
      [5, 1.35],
      [20, 1],
    ],
  })
  assert.deepEqual(
    [0, 5, 19, 20].map((x) => factorAt(data, x)),
    [1, 1.35, 1.35, 1],
  )
  assert.ok(run(data, begin(), 120).x > run(house(), begin(), 120).x + 2)
  const slow = run(house({ bubbles: [[0, 100]] }), begin(), 30, true)
  assert.equal(slow.on, null, 'nelle bolle ci mette di più')
  assert.equal(run(house(), begin(), 34, true).on, 'muro')
})

test('i gettoni si prendono una volta sola e valgono cinque punti', () => {
  const data = house({
    coins: [
      [4, 0.7],
      [4, 9],
    ],
    spikes: [[9, 10, 0, 0.95]],
  })
  const end = race(data, { taps: [] })!
  assert.deepEqual([end.coins, end.taken], [1, [0]])
  assert.equal(pointsOf(end), Math.floor(end.x) + COIN)
  assert.equal(countGravity(data, { taps: [] })!.score, pointsOf(end))
})

test('la casa del giorno: partenza libera, si può andare avanti molto, e pesa poco', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const data = generateGravityData(seeded(seed * 7_919))
    assert.ok(Math.min(...data.spikes.map(([a]) => a), ...data.carpets.map(([a]) => a)) >= CALM - 1.5)
    assert.equal(plan(data, begin(), LENGTH, 0.12, 400_000).far, LENGTH, `si arriva in fondo (${seed})`)
    assert.ok(JSON.stringify(data).length < 16_000)
    assert.ok(data.portals.length >= 6 && data.bubbles.length >= 2, 'le stanze speciali')
    assert.ok(data.coins.length > 60 && data.carpets.length > 10, 'gettoni e tappeti')
    for (const [x, y] of data.coins) assert.ok(y > 0 && y < HIGH && x > CALM - 2)
    assert.equal(race(data, { taps: [] })!.over, 'spine', 'chi non tocca niente si ferma subito')
    assert.ok(countGravity(data, { taps: [] })!.score < 30)
  }
})

test('la stessa corsa dà sempre gli stessi punti, e chi va più lontano ne fa di più', () => {
  const data = generateGravityData(seeded(77))
  const scores = [40, 120, 300, 700].map((metres) => {
    const move = JSON.parse(JSON.stringify(playGravity(data, metres)))
    assert.ok(gravityMoveSchema.safeParse(move).success)
    assert.deepEqual(countGravity(data, move), countGravity(data, move))
    const end = race(data, move)!
    assert.ok(end.x >= metres, `${end.x} di ${metres}`)
    return pointsOf(end)
  })
  assert.deepEqual(
    scores,
    scores.toSorted((a, b) => a - b),
  )
  assert.deepEqual([gravityAccuracy(0), gravityAccuracy(99_999)], [0, 100])
})

test('tocchi impossibili e corse troppo svelte non passano', () => {
  const data = generateGravityData(seeded(5))
  assert.equal(countGravity(data, { taps: [3, 0] }), null, 'due tocchi nello stesso scatto')
  assert.equal(countGravity(data, { taps: [50_000] }), null, 'un tocco dopo la fine')
  for (const taps of [[-1], [1.5], Array(MAX_TAPS + 1).fill(5)]) assert.equal(gravityMoveSchema.safeParse({ taps }).success, false)
  assert.equal(gravityMoveSchema.safeParse({ taps: [], score: 9 }).success, false)
  const move = playGravity(data, 200)
  const ms = race(data, move)!.tick * TICK_MS
  assert.deepEqual([acceptableGravity(data, move, ms / 2), acceptableGravity(data, move, ms)], [false, true])
})

test('in gara: un turno solo, e la corsa la rifà il server', async () => {
  const s = await setup({ games: [gravityGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<GravityData>
  assert.deepEqual([challenge.game.id, challenge.data], ['gravita', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as GravityData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<GravityData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, GRAVITY_LIMIT_MS])
  const move = playGravity(data, 150)
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'centocinquanta metri in un istante')
  s.clock.advance(Math.ceil(race(data, move)!.tick * TICK_MS) + 500)
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<GravityData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ taps: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<GravityData>
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.score]),
    [
      ['vale', countGravity(data, move)!.score],
      ['luca', countGravity(data, { taps: [] })!.score],
    ],
  )
})
