import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bandGame } from '../server/games/band.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableBand,
  bandAccuracy,
  bandMoveSchema,
  beatAt,
  bestBand,
  COMBOS,
  countBand,
  generateBandData,
  LANES,
  limitOf,
  MAX_PRESSES,
  openingOf,
  PARTS,
  perfectBand,
  perform,
  playBand,
  timesOf,
  validPresses,
  WASTE_POINTS,
  WINDOW,
  type BandData,
  type Note,
  type Press,
} from '../shared/band.ts'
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

const note = (at: number, lane: Note['lane'] = 0, hold = 0): Note => ({ at, lane, hold, midi: [60] })
const song = (...notes: Note[]): BandData => ({ bars: [{ at: 0, beat: 500, chord: '' }], notes, end: 60_000 })

test('i brani: 45–75 secondi, suonabili con due pollici, con note lunghe e tutti e tre i musicisti', () => {
  for (let i = 0; i < 40; i++) {
    const data = generateBandData(seeded(i))
    assert.ok(data.end >= 45_000 && data.end <= 75_000, `${data.end}`)
    assert.ok(data.notes.some((n) => n.hold > 0))
    for (let lane = 0; lane < LANES; lane++) {
      const mine = data.notes.filter((n) => n.lane === lane)
      assert.ok(mine.length > data.notes.length / 8, `musicista ${lane}: ${mine.length} di ${data.notes.length}`)
      mine.slice(1).forEach((n, j) => {
        const before = mine[j]!
        // Le finestre di due note dello stesso musicista non si toccano: ogni tocco ha una nota sola.
        assert.ok(n.at - before.at > 2 * WINDOW && n.at > before.at + before.hold + 150)
      })
    }
    data.notes.forEach((n, j) => {
      assert.ok(Number.isInteger(n.at) && Number.isInteger(n.hold) && n.midi.every((m) => m >= 36 && m <= 90))
      assert.ok(j === 0 || data.notes[j - 1]!.at <= n.at)
      const together = data.notes.filter((o) => o.at <= n.at && (o.at === n.at || o.at + o.hold >= n.at))
      assert.ok(together.length <= 2, 'mai più di due dita')
    })
    assert.ok(data.notes[0]!.at >= data.bars[1]!.at, 'prima si conta')
  }
  for (const stuck of [0, 0.5, 0.999]) assert.ok(generateBandData(() => stuck).notes.length)
})

test('la difficoltà sale senza scalini: le note al secondo crescono sempre di circa lo stesso', () => {
  const random = seeded(3)
  const rate = PARTS.map(() => 0)
  const songs = 40
  for (let i = 0; i < songs; i++) {
    const data = generateBandData(random)
    let bar = 1
    PARTS.forEach((part, p) => {
      const from = data.bars[bar]!.at
      bar += part.bars
      const to = data.bars[bar]!.at
      rate[p]! += data.notes.filter((n) => n.at >= from && n.at < to).length / ((to - from) / 1000) / songs
    })
  }
  assert.ok(rate[0]! > 1.2, `l'inizio non è lento: ${rate.join(' ')}`)
  rate.slice(1).forEach((r, i) => assert.ok(r - rate[i]! > 0.3 && r - rate[i]! < 1.1, rate.join(' ')))
})

test('più si è a tempo più punti; fuori tempo la nota è persa e il tocco è a vuoto', () => {
  const data = song(note(1000), note(3000))
  const points = (off: number) => perform(data, [[0, 1000 + off, 1100 + off]], 1200).score
  assert.equal(points(0), 100)
  assert.equal(points(15), 100, 'uno scarto che non si sente')
  assert.ok(points(40) < 100 && points(90) < points(40) && points(-90) === points(90))
  const late = perform(data, [[0, 1000 + WINDOW + 1, 1300]], 2000)
  assert.deepEqual(
    late.marks.map((m) => m.kind),
    ['saltata', 'vuoto'],
  )
  assert.deepEqual([late.score, late.errors], [0, 2])
  assert.equal(perform(data, [[1, 1000, 1100]], 1100).errors, 1, 'il musicista sbagliato')
})

test('le note lunghe si tengono: chi lascia presto prende meno e perde la fila', () => {
  const data = song(note(1000, 0, 1000), note(3000))
  const full = perform(data, [[0, 1000, 2000]], 2500)
  const soon = perform(data, [[0, 1000, 1400]], 2500)
  assert.equal(full.combo, 1)
  assert.equal(soon.combo, 0)
  assert.ok(full.score > soon.score && soon.score > 100)
  assert.equal(perform(data, [[0, 1000, 1850]], 2500).score, full.score, 'un attimo prima va bene lo stesso')
  assert.equal(perform(data, [[0, 1000, 9000]], 2500).score, full.score, 'tenere di più non dà niente')
  // Mentre il dito è ancora giù la coda non è ancora contata.
  assert.equal(perform(data, [[0, 1000, Infinity]], 1500).score, 100)
})

test('di fila i punti crescono fino al triplo, e un errore fa ripartire', () => {
  const notes = Array.from({ length: 40 }, (_, i) => note(1000 + i * 500, (i % 3) as Note['lane']))
  const data = song(...notes)
  assert.deepEqual([timesOf(0), timesOf(COMBOS[0]), timesOf(COMBOS[1])], [1, 2, 3])
  const all = perfectBand(data).presses
  assert.equal(countBand(data, { presses: all })!.score, 100 * (9 + 2 * 20 + 3 * 11))
  const missed = perform(data, [...all.slice(0, 20), ...all.slice(21)])
  assert.deepEqual([missed.longest, missed.combo, missed.errors], [20, 19, 1])
})

test('battere a caso non conviene', () => {
  const data = generateBandData(seeded(5))
  const presses: Press[] = []
  for (let t = 2500; t < data.end && presses.length < MAX_PRESSES - LANES; t += 220) {
    for (let lane = 0; lane < LANES; lane++) presses.push([lane, t + lane, t + lane + 100])
  }
  const { score } = countBand(data, { presses })!
  assert.ok(bandAccuracy(data, score) < 15, `${bandAccuracy(data, score)}`)
  // Un tocco a vuoto toglie punti, ma mai sotto zero.
  const one = song(note(1000), note(9000))
  assert.equal(countBand(one, { presses: [[0, 1000, 1050], [1, 1500, 1550]] })!.score, 100 - WASTE_POINTS) // prettier-ignore
  assert.equal(countBand(one, { presses: [[1, 1500, 1550]] })!.score, 0)
})

test('chi va meglio a tempo ha più precisione; 100 solo quasi perfetti', () => {
  const random = seeded(11)
  const means = [{ drift: 220, skip: 0.2 }, { drift: 140, skip: 0.06 }, { drift: 100, skip: 0.01 }, { drift: 40 }].map((skill) => {
    let sum = 0
    for (let i = 0; i < 8; i++) {
      const data = generateBandData(random)
      const move = playBand(data, { ...skill, random })
      assert.ok(bandMoveSchema.safeParse(move).success)
      sum += bandAccuracy(data, countBand(data, move)!.score) / 8
    }
    return sum
  })
  assert.deepEqual(
    [...means].sort((a, b) => a - b),
    means,
  )
  assert.ok(means[0]! < 55 && means[1]! < 85 && means[3] === 100, means.join(' '))
  const data = generateBandData(random)
  assert.deepEqual([bandAccuracy(data, 0), bandAccuracy(data, bestBand(data))], [0, 100])
})

test('mentre si suona e alla fine i punti sono gli stessi', () => {
  const data = generateBandData(seeded(8))
  const { presses } = playBand(data, { drift: 120, skip: 0.1, random: seeded(9) })
  let before = 0
  for (let t = 0; t <= data.end + WINDOW; t += 700) {
    const now = perform(data, presses, t)
    assert.ok(now.marks.length >= before)
    before = now.marks.length
  }
  assert.deepEqual(perform(data, presses, data.end + WINDOW), perform(data, presses))
  assert.ok(beatAt(data, data.bars[3]!.at) === 12)
})

test('i tocchi impossibili non passano', () => {
  assert.equal(validPresses([[0, 100, 200], [0, 200, 300]]), false) // prettier-ignore
  assert.equal(validPresses([[0, 100, 200], [1, 50, 60]]), false) // prettier-ignore
  assert.equal(validPresses([[0, 100, 90]]), false)
  assert.equal(validPresses([[0, 100, 200], [1, 100, 200], [0, 201, 300]]), true) // prettier-ignore
  assert.equal(countBand(song(note(1000)), { presses: [[0, 100, 90]] }), null)
  for (const press of [
    [3, 0, 1],
    [0, -1, 1],
    [0, 0.5, 1],
    [0, 1],
    [0, 1, 200_000],
  ])
    assert.equal(bandMoveSchema.safeParse({ presses: [press] }).success, false)
  assert.equal(bandMoveSchema.safeParse({ presses: Array.from({ length: MAX_PRESSES + 1 }, (_, i) => [0, i, i]) }).success, false)
})

test('la prova libera è solo l’inizio del brano', () => {
  const data = generateBandData(seeded(2))
  const opening = openingOf(data)
  assert.ok(opening.end > 20_000 && opening.end < 35_000)
  assert.ok(opening.notes.length > 20 && opening.notes.every((n) => n.at + n.hold < opening.end))
})

test('in gara: un turno solo, e il concerto lo rifà il server', async () => {
  const s = await setup({ games: [bandGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<BandData>
  assert.deepEqual([challenge.game.id, challenge.data], ['banda', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as BandData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<BandData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, limitOf(data)])
  const move = playBand(data, { drift: 60 })
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'un minuto di musica in un istante')
  assert.equal(acceptableBand(move, 0), false)
  s.clock.advance(data.end + 1_000)
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<BandData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ presses: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<BandData>
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.score]),
    [
      ['vale', countBand(data, move)!.score],
      ['luca', 0],
    ],
  )
})
