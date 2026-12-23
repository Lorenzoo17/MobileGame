import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fishingGame } from '../server/games/fishing.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableFishing,
  BUSY_MS,
  CASTS,
  CENTRE,
  countFishing,
  currentAt,
  DIVE_FROM,
  diveOf,
  DROP_MS,
  FISHING_LIMIT_MS,
  FLIP_MS,
  fishingAccuracy,
  fishingMoveSchema,
  generateFishingData,
  haulsOf,
  isJunk,
  MAGNET,
  meanOff,
  placeOf,
  PLAY_MS,
  playFishing,
  PRIZE_INFO,
  PRIZES,
  REACH_X,
  RINGS,
  STOCK,
  totalOf,
  touching,
  TUB,
  type Cast,
  type FishingData,
} from '../shared/fishing.ts'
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

/** Quando e dove rilasciare per prendere in pieno il premio n, da un certo momento in poi. */
function aimAt(data: FishingData, n: number, from: number): Cast {
  let best: { at: number; x: number; y: number } | null = null
  for (let at = from; at < Math.min(PLAY_MS, from + 9_000); at += 5) {
    if (diveOf(data.floaters[n]!, at + DROP_MS) > 0.5) continue
    const { x, y } = placeOf(data, data.floaters[n]!, at + DROP_MS)
    if (!best || Math.abs(y) < best.y) best = { at, x: Math.round(x * 1000), y: Math.abs(y) }
  }
  return [best!.at, best!.x]
}
const find = (data: FishingData, test: (n: number) => boolean) => data.floaters.findIndex((_, n) => test(n))

test('la vasca del giorno: sempre gli stessi premi, che non si toccano e non escono mai', () => {
  for (let i = 0; i < 25; i++) {
    const data = generateFishingData(seeded(i))
    for (const kind of PRIZES) assert.equal(data.floaters.filter((f) => f.kind === kind).length, STOCK[kind])
    RINGS.forEach(({ seats }, ring) => assert.equal(data.floaters.filter((f) => f.ring === ring).length, seats))
    for (let t = 0; t <= FISHING_LIMIT_MS; t += 700) {
      const places = data.floaters.map((f) => ({ ...placeOf(data, f, t), r: PRIZE_INFO[f.kind].r }))
      for (const [a, one] of places.entries()) {
        assert.ok(Math.hypot(one.x, one.y) + one.r < TUB)
        for (const two of places.slice(0, a)) assert.ok(Math.hypot(one.x - two.x, one.y - two.y) > one.r + two.r, 'si toccano')
      }
    }
  }
  for (const stuck of [0, 0.5, 0.999]) assert.equal(generateFishingData(() => stuck).floaters.length, 23)
})

test('i premi girano senza salti e sempre un po’ più in fretta', () => {
  const data = generateFishingData(seeded(3))
  const floater = data.floaters.find((f) => f.kind === 'papera')!
  const speedAt = (t: number) => {
    const [a, b] = [placeOf(data, floater, t), placeOf(data, floater, t + 20)]
    return Math.hypot(b.x - a.x, b.y - a.y) / 0.02
  }
  for (let t = 0; t < PLAY_MS; t += 100) assert.ok(speedAt(t) < 3.8)
  assert.ok(speedAt(55_000) > speedAt(1_000) * 1.9)
  // I conti fatti a mano danno lo stesso risultato della libreria.
  const { x, y } = placeOf(data, { kind: 'papera', ring: 1, start: 0, sway: 0, phase: 0 }, 0)
  assert.ok(Math.abs(x - RINGS[1].radius) < 1e-6 && Math.abs(y) < 1e-6)
})

test('ogni corrente cambia verso una volta: si ferma piano e riparte dall’altra parte', () => {
  for (let i = 0; i < 20; i++) {
    const { currents } = generateFishingData(seeded(200 + i))
    assert.equal(currents.length, RINGS.length)
    const flips = currents.flatMap((c) => c.flips).sort((a, b) => a - b)
    assert.ok(flips[0]! >= 15_000 && flips.at(-1)! < 45_000 && flips.every((f, k) => !k || f - flips[k - 1]! >= 10_000), 'una alla volta')
    for (const current of currents) {
      const flip = current.flips[0]!
      const [before, middle, after] = [
        currentAt(current, flip - 10),
        currentAt(current, flip + FLIP_MS / 2),
        currentAt(current, flip + FLIP_MS),
      ]
      assert.equal(before.dir, Math.sign(current.spin))
      assert.ok(Math.abs(middle.dir) < 1e-9)
      assert.ok(Math.abs(after.dir + before.dir) < 1e-9)
      // La strada fatta è la somma dei passetti: nessun salto mentre gira.
      let last = currentAt(current, 0).turned
      for (let t = 20; t <= PLAY_MS; t += 20) {
        const { turned, dir } = currentAt(current, t)
        const pace = 1 + (1.35 * t) / PLAY_MS
        const wanted = ((Math.abs(current.spin) / 1000) * pace * dir * 20) / 1000
        assert.ok(Math.abs(turned - last - wanted) < 2e-3)
        last = turned
      }
    }
  }
})

test('corone e stelle si tuffano: sott’acqua non si prendono, gli altri restano sempre a galla', () => {
  const data = generateFishingData(seeded(9))
  for (const [n, floater] of data.floaters.entries()) {
    const times = Array.from({ length: 600 }, (_, i) => i * 100)
    const under = times.filter((t) => diveOf(floater, t) > 0.5)
    if (floater.kind !== 'corona' && floater.kind !== 'stella') {
      assert.equal(under.length, 0)
      continue
    }
    assert.ok(under[0]! >= DIVE_FROM && under.length > 120 && under.length < 260)
    // Quando passa sotto il magnete si prende solo se è a galla.
    const crossing = times.filter((t) => Math.abs(placeOf(data, floater, t).y) < 0.2)
    const caught = (t: number) => touching(data, new Set(), placeOf(data, floater, t).x, t).some((c) => c.n === n)
    assert.ok(crossing.length > 5 && crossing.every((t) => caught(t) === diveOf(floater, t) <= 0.5))
  }
})

test('conta dove e quando: preso al centro vale doppio, di lato vale uno, lontano niente', () => {
  const data = generateFishingData(seeded(7))
  const n = find(data, (i) => data.floaters[i]!.kind === 'pesce')
  const [at, x] = aimAt(data, n, 2_000)
  const full = haulsOf(data, { casts: [[at, x]] })![0]!
  assert.deepEqual([full.caught[0]!.n, full.caught[0]!.centred, full.caught[0]!.points], [n, true, 40])
  assert.ok(full.caught[0]!.off <= CENTRE)
  const { x: exact, y } = placeOf(data, data.floaters[n]!, at + DROP_MS)
  for (const [shift, points] of [
    [CENTRE + 0.05, 20],
    [PRIZE_INFO.pesce.r + MAGNET - 0.02, 20],
    [PRIZE_INFO.pesce.r + MAGNET + 0.02, null],
  ] as const)
    // prettier-ignore
    for (const side of [-1, 1]) {
      const aside = Math.round((exact + side * Math.sqrt(shift * shift - y * y)) * 1000)
      if (Math.abs(aside) > REACH_X * 1000) continue
      const mine = haulsOf(data, { casts: [[at, aside]] })![0]!.caught.find((c) => c.n === n)
      assert.equal(mine?.points ?? null, points)
    }
  // Stesso posto, ma troppo tardi: è già passato.
  assert.ok(!haulsOf(data, { casts: [[at + 1_200, x]] })![0]!.caught.some((c) => c.n === n))
})

test('gli scarti tolgono punti, ma il totale non va mai sotto zero; un premio si prende una volta sola', () => {
  const data = generateFishingData(seeded(11))
  const junk = find(data, (i) => isJunk(data.floaters[i]!.kind))
  const only = { ...data, floaters: [data.floaters[junk]!] }
  assert.deepEqual(countFishing(only, { casts: [aimAt(only, 0, 1_000)] }), { score: 0, tiebreak: 0 })
  assert.equal(haulsOf(only, { casts: [aimAt(only, 0, 1_000)] })![0]!.points, -15)

  const duck: FishingData = { ...data, floaters: [data.floaters.find((f) => f.kind === 'papera')!] }
  const first = aimAt(duck, 0, 1_000)
  const second = aimAt(duck, 0, first[0] + BUSY_MS)
  const hauls = haulsOf(duck, { casts: [first, second] })!
  assert.deepEqual([hauls[0]!.points, hauls[1]!.caught], [20, []])
  assert.equal(totalOf(hauls), 20)
})

test('ogni corona ha quasi sempre uno scarto alle calcagna', () => {
  let near = 0
  for (let i = 0; i < 40; i++) {
    const data = generateFishingData(seeded(100 + i))
    const places = data.floaters.map((f) => ({ ...placeOf(data, f, 0), kind: f.kind }))
    for (const crown of places.filter((p) => p.kind === 'corona'))
      if (places.some((p) => isJunk(p.kind) && Math.hypot(p.x - crown.x, p.y - crown.y) < 0.8)) near++
  }
  assert.ok(near >= 70, `${near} su 80`)
})

test('chi mira meglio fa più punti, e a caso si fa poco', () => {
  const random = seeded(21)
  const vats = 30
  const means = [null, { late: 350, aside: 0.45, think: 3_000 }, { late: 190, aside: 0.25, think: 2_200 }, {}].map((skill) => {
    let sum = 0
    for (let i = 0; i < vats; i++) {
      const data = generateFishingData(random)
      const move = skill
        ? playFishing(data, { ...skill, random })
        : { casts: Array.from({ length: CASTS }, (_, k): Cast => [k * 5_000, Math.round((random() * 6 - 3) * 1000)]) }
      sum += fishingAccuracy(countFishing(data, move)!.score) / vats
    }
    return sum
  })
  assert.ok(means[0]! < 30 && means[1]! > 45 && means[1]! < means[2]! && means[2]! < 92 && means[3]! > 97, means.join(' '))
  assert.deepEqual([fishingAccuracy(0), fishingAccuracy(1_000)], [0, 100])
})

test('a parità di punti vince chi è più al centro; i lanci impossibili non passano', () => {
  const vat = generateFishingData(seeded(5))
  const data: FishingData = { ...vat, floaters: [vat.floaters.find((f) => f.kind === 'papera')!] }
  const [at, x] = aimAt(data, 0, 1_000)
  const near = countFishing(data, { casts: [[at, x + (x > 0 ? -220 : 220)]] })!
  const far = countFishing(data, { casts: [[at, x + (x > 0 ? -480 : 480)]] })!
  assert.ok(near.score === 10 && far.score === 10 && near.tiebreak > far.tiebreak)
  assert.equal(meanOff([]), null)
  assert.equal(countFishing(data, { casts: [[1_000, 0], [1_000 + BUSY_MS - 1, 0]] }), null, 'il magnete era ancora giù') // prettier-ignore
  const many = Array.from({ length: CASTS + 1 }, (_, i) => [i * BUSY_MS, 0])
  for (const casts of [many, [[-1, 0]], [[PLAY_MS + 1, 0]], [[0, 3_001]], [[0.5, 0]], [[0]], [[0, 0, 0]]])
    assert.equal(fishingMoveSchema.safeParse({ casts }).success, false)
})

test('in gara: un turno solo, e la pesca la rifà il server', async () => {
  const s = await setup({ games: [fishingGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<FishingData>
  assert.deepEqual([challenge.game.id, challenge.data], ['pesca', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as FishingData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<FishingData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, FISHING_LIMIT_MS])
  const move = playFishing(data)
  assert.equal(move.casts.length, CASTS)
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'dieci pescate in un istante')
  assert.equal(acceptableFishing(data, move, 0), false)
  s.clock.advance(move.casts.at(-1)![0] + BUSY_MS)
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<FishingData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ casts: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<FishingData>
  const scores = Object.fromEntries(seen.entries.map((e) => [e.player.name, e.score]))
  assert.deepEqual(scores, { vale: countFishing(data, move)!.score, luca: 0 })
})
