import assert from 'node:assert/strict'
import { test } from 'node:test'
import { popcornGame } from '../server/games/popcorn.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptablePopcorn,
  BUCKET_MS,
  countPopcorn,
  FULL,
  generatePopcornData,
  HITS,
  LEVELS,
  levelOf,
  MISS_PART,
  needleAt,
  NEXT_MS,
  planOf,
  playPopcorn,
  POPCORN_LIMIT_MS,
  popcornAccuracy,
  popcornMoveSchema,
  popcornOf,
  replay,
  SHOCK_MS,
  slideAt,
  START_MS,
  zoneAt,
  type Dial,
  type PopcornData,
} from '../shared/popcorn.ts'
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
const DAYS = Array.from({ length: 40 }, (_, i) => generatePopcornData(seeded(i)))

/** Un quadrante semplice: verde in mezzo, azzurro a destra, rosso a sinistra; l'ago fa un giro in due secondi. */
const plain: Dial = {
  zones: [
    { kind: 'rosso', from: 100, to: 200 },
    { kind: 'verde', from: 400, to: 600 },
    { kind: 'azzurro', from: 800, to: 900 },
  ],
  sweepMs: 1_000,
  right: false,
  uneven: 0,
  slide: 0,
  slideMs: 1,
  steam: null,
  ms: 3_000,
}
const simple: PopcornData = { dials: Array.from({ length: 4 }, () => plain) }
const at = (...taps: number[]) => replay(simple, { taps: taps.map((t) => START_MS + t) })

test('i quadranti sono fatti bene: le fasce non si toccano fuori posto e l’ago ci arriva sempre', () => {
  for (const { dials } of [...DAYS, ...[0, 0.5, 0.999].map((x) => generatePopcornData(() => x))]) {
    assert.equal(dials.length, LEVELS * HITS)
    for (const [i, dial] of dials.entries()) {
      const plan = planOf(levelOf(i))
      const good = dial.zones.filter((zone) => zone.kind !== 'rosso')
      assert.ok(dial.zones.some((zone) => zone.kind === 'verde'))
      assert.ok(dial.zones.length - good.length <= plan.reds)
      dial.zones.forEach((zone, k) => {
        assert.ok(zone.to > zone.from && zone.from >= dial.slide && zone.to <= FULL - dial.slide)
        assert.ok(!k || zone.from >= dial.zones[k - 1]!.to, `quadrante ${i}`)
      })
      if (dial.steam) assert.ok(!dial.slide && good.every(({ from, to }) => to < dial.steam![0] || from > dial.steam![1]))
      assert.ok(dial.ms > dial.sweepMs * 2, 'c’è tempo per almeno due passaggi')
    }
  }
})

test('l’ago va e viene senza salti, e resta nel quadrante', () => {
  for (const uneven of [0, 0.55, -0.55])
    for (const right of [false, true]) {
      const dial = { ...plain, uneven, right, slide: 80, slideMs: 700 }
      assert.equal(needleAt(dial, 0), right ? FULL : 0)
      assert.ok(Math.abs(needleAt(dial, 1_000) - (right ? 0 : FULL)) < 1e-6)
      assert.equal(slideAt(dial, 0), 0)
      for (let t = 0; t < 4_000; t += 5) {
        const step = Math.abs(needleAt(dial, t + 5) - needleAt(dial, t))
        assert.ok(step <= 8.1 && needleAt(dial, t) >= 0 && needleAt(dial, t) <= FULL)
        assert.ok(Math.abs(slideAt(dial, t)) <= 80.001)
      }
    }
  const sliding = { ...plain, slide: 100, slideMs: 1_000 }
  assert.deepEqual([slideAt(sliding, 500), slideAt(sliding, 1_500)], [100, -100])
  assert.equal(zoneAt(sliding, 500), sliding.zones[1], 'la fascia si è spostata, e l’ago è sul suo bordo')
  assert.equal(zoneAt(sliding, 480), null)
})

test('al centro escono più popcorn, sull’azzurro il doppio', () => {
  assert.deepEqual([popcornOf('verde', 0), popcornOf('verde', 1), popcornOf('verde', -0.5), popcornOf('azzurro', 0)], [20, 10, 15, 40])
  assert.equal(at(500)!.popcorn, 20)
  assert.equal(at(450)!.popcorn, 15)
  assert.equal(at(850)!.popcorn, 40)
  // Al ritorno l'ago ripassa sulle stesse fasce.
  assert.equal(at(1_500)!.popcorn, 20)
  // Il quadrante dopo comincia dopo una pausa, il secchiello dopo con una un po' più lunga.
  const second = 500 + NEXT_MS + 500
  const third = second + NEXT_MS + 500
  assert.equal(at(500, second, third)!.popcorn, 60)
  assert.deepEqual(at(500, second, third, third + BUCKET_MS + 500)!.over, { why: 'finito', at: START_MS + third + BUCKET_MS + 500 })
  assert.equal(at(500, 600), null, 'l’ago nuovo non è ancora partito')
})

test('a vuoto si perde tempo, sul rosso o a tempo finito si brucia', () => {
  assert.deepEqual(at()!.over, { why: 'tempo', at: START_MS + 3_000 })
  assert.deepEqual(at(150)!.over, { why: 'rosso', at: START_MS + 150 })
  assert.equal(at(150, 500), null, 'dopo il rosso non si gioca più')
  const once = at(300)!
  assert.deepEqual([once.popcorn, once.misses, once.over.at], [0, 1, START_MS + 3_000 - 3_000 * MISS_PART])
  assert.equal(at(300, 500), null, 'la scossa dura un attimo')
  assert.equal(at(220, 220 + SHOCK_MS)!.popcorn, popcornOf('verde', -0.2))
  // Tre a vuoto e il tempo è finito, anche se si continua a toccare.
  assert.equal(at(300, 620, 920)!.over.why, 'tempo')
  assert.equal(at(300, 620, 920, 1_500), null)
})

test('sempre più difficile, poco alla volta, e chi ha più mira fa più popcorn', () => {
  for (let n = 1; n < LEVELS; n++) {
    const [a, b] = [planOf(n - 1), planOf(n)]
    assert.ok(a.sweepMs >= b.sweepMs && a.sweepMs - b.sweepMs <= 60 && a.green >= b.green && a.green - b.green <= 8)
    assert.ok(b.reds - a.reds >= 0 && b.reds - a.reds <= 1)
  }
  const scores = [80, 52, 36, 24, 15].map((slip, i) => {
    const random = seeded(90 + i)
    return DAYS.map((data) => replay(data, playPopcorn(data, { slip, random }))!.popcorn)
  })
  const means = scores.map((list) => list.reduce((a, b) => a + b, 0) / list.length)
  assert.deepEqual([...means].sort((a, b) => a - b), means) // prettier-ignore
  assert.ok(means[2]! > 400 && means[2]! < 750, `il giocatore medio: ${means[2]}`)
  // I pareggi sono rari: partite diverse danno quasi sempre punteggi diversi.
  assert.ok(new Set(scores[2]).size >= 32, `${new Set(scores[2]).size} punteggi diversi su 40`)
  assert.deepEqual([popcornAccuracy(0), popcornAccuracy(1_000)], [0, 100])
  // Toccare a raffica non serve.
  const spam = DAYS.map((data) => {
    let taps: number[] = []
    for (let t = START_MS; t < 60_000; t += 20) if (replay(data, { taps: [...taps, t] })) taps = [...taps, t]
    return replay(data, { taps })!.popcorn
  })
  assert.ok(spam.reduce((a, b) => a + b, 0) / spam.length < means[0]!)
})

test('contano i popcorn, poi il tempo; i tocchi impossibili non passano', () => {
  const early = countPopcorn(simple, { taps: [START_MS + 500] })!
  const late = countPopcorn(simple, { taps: [START_MS + 1_500] })!
  assert.ok(early.score === 20 && late.score === 20 && early.tiebreak > late.tiebreak)
  assert.deepEqual(countPopcorn(simple, { taps: [] }), { score: 0, tiebreak: 0 })
  assert.equal(countPopcorn(simple, { taps: [START_MS + 500, START_MS + 500] }), null)
  assert.equal(countPopcorn(simple, { taps: [START_MS - 1] }), null, 'prima della partenza')
  for (const taps of [[-1], [0.5], ['1'], [POPCORN_LIMIT_MS + 1], Array.from({ length: LEVELS * HITS * 4 + 1 }, (_, i) => i)])
    assert.equal(popcornMoveSchema.safeParse({ taps }).success, false)
  const move = { taps: [START_MS + 1_500] }
  assert.ok(acceptablePopcorn(simple, move, START_MS + 1_400) && !acceptablePopcorn(simple, move, 1_000))
})

test('in gara: un turno solo, e i popcorn li conta il server', async () => {
  const s = await setup({ games: [popcornGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<PopcornData>
  assert.deepEqual([challenge.game.id, challenge.data], ['popcorn', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as PopcornData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<PopcornData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, POPCORN_LIMIT_MS])
  const move = playPopcorn(data, { slip: 15, random: seeded(3) })
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'una partita intera in un istante')
  s.clock.advance(move.taps.at(-1)!)
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<PopcornData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ taps: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<PopcornData>
  const scores = Object.fromEntries(seen.entries.map((e) => [e.player.name, e.score]))
  assert.deepEqual(scores, { vale: countPopcorn(data, move)!.score, luca: 0 })
  assert.ok(scores.vale! > 100)
})
