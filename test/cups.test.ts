import assert from 'node:assert/strict'
import { test } from 'node:test'
import { cupsGame } from '../server/games/cups.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  answerStart,
  countCups,
  CUPS_LEVELS,
  CUPS_LIMITS_MS,
  cupsAccuracy,
  cupsAfter,
  cupsMoveSchema,
  finalSlots,
  foundIn,
  generateCupsData,
  viewOf,
  type CupsData,
  type CupsView,
  type Slot,
} from '../shared/cups.ts'
import { setup } from './setup.ts'

const data: CupsData = {
  rounds: [
    {
      prizes: [0],
      swaps: [
        [0, 1],
        [1, 2],
        [0, 2],
      ],
    },
    {
      prizes: [0, 2],
      swaps: [
        [0, 1],
        [0, 2],
        [1, 2],
        [0, 1],
      ],
    },
    {
      prizes: [1, 0],
      swaps: [
        [0, 2],
        [0, 1],
        [1, 2],
        [0, 2],
        [0, 1],
      ],
    },
  ],
}

test('i cilindri si scambiano a coppie e i premi vanno con loro', () => {
  // Il cilindro 0 va al posto 1, poi al 2, poi al 0.
  assert.deepEqual(cupsAfter(data.rounds[0]!.swaps, 1), [1, 0, 2])
  assert.deepEqual(cupsAfter(data.rounds[0]!.swaps, 2), [1, 2, 0])
  assert.deepEqual(finalSlots(data.rounds[0]!), [0])
  assert.equal(foundIn(data.rounds[0]!, [0]), 1)
  assert.equal(foundIn(data.rounds[0]!, [1]), 0)
  assert.equal(foundIn(data.rounds[0]!, null), 0)
  const [star, heart] = finalSlots(data.rounds[1]!)
  assert.equal(foundIn(data.rounds[1]!, [star!, heart!]), 2)
  assert.equal(foundIn(data.rounds[1]!, [heart!, star!]), 0, 'prima la stella, poi il cuore')
  assert.equal(foundIn(data.rounds[1]!, [star!]), 1, 'il tempo è finito prima del cuore')
  const other = ([0, 1, 2] as Slot[]).find((s) => s !== star && s !== heart)!
  assert.equal(foundIn(data.rounds[1]!, [other, heart!]), 0, 'stella sbagliata: il cuore non conta più')
})

test('senza fine: un premio trovato vale uno, fino al primo sbagliato; lì la partita finisce', () => {
  const right = data.rounds.map(finalSlots)
  assert.deepEqual(countCups(data, { picks: right }), { score: 5, tiebreak: 0 })
  const lastWrong = right.map((p, i) => (i === 2 ? [] : p))
  const firstWrong = right.map((p, i) => (i === 0 ? [((p[0]! + 1) % 3) as Slot] : p))
  const heartMissed = right.map((p, i) => (i === 1 ? p.slice(0, 1) : p))
  assert.deepEqual(countCups(data, { picks: lastWrong }), { score: 3, tiebreak: 0 })
  assert.deepEqual(countCups(data, { picks: firstWrong }), { score: 0, tiebreak: 0 }, 'dopo l’errore non conta più niente')
  assert.deepEqual(countCups(data, { picks: heartMissed }), { score: 2, tiebreak: 0 })
  const over = cupsGame.rounds!.over!
  assert.deepEqual([over(data, 1, right[1]!), over(data, 1, right[1]!.slice(0, 1)), over(data, 0, null)], [false, true, true])
  assert.deepEqual([0, 1, 3, 5, 9, 14, 15, 40].map(cupsAccuracy), [0, 20, 40, 60, 85, 97, 100, 100])
  const picks = (round: Slot[]) => CUPS_LEVELS.map((_, i) => (i === 1 ? round : []))
  assert.ok(cupsMoveSchema.safeParse({ picks: picks([0, 1]) }).success)
  assert.ok(!cupsMoveSchema.safeParse({ picks: picks([1, 1]) }).success, 'due volte lo stesso cilindro')
  assert.ok(!cupsMoveSchema.safeParse({ picks: picks([1, 2, 0]) }).success)
})

test('giri generati: 5, 7, 9… scambi sempre più veloci, la stella si muove davvero, mai due scambi uguali di fila', () => {
  for (let i = 0; i < 40; i++) {
    const d = generateCupsData()
    d.rounds.forEach((round, r) => {
      const level = CUPS_LEVELS[r]!
      assert.equal(round.swaps.length, level.swapCount)
      assert.equal(round.prizes.length, level.prizeCount)
      assert.equal(new Set(round.prizes).size, round.prizes.length, 'stella e cuore sotto cilindri diversi')
      round.swaps.forEach((s, k) => k > 0 && assert.notDeepEqual(s, round.swaps[k - 1]))
      assert.ok(round.swaps.every(([a, b]) => a !== b))
    })
  }
  assert.deepEqual(
    CUPS_LEVELS.slice(0, 4).map((l) => l.swapCount),
    [5, 7, 9, 11],
  )
  CUPS_LEVELS.forEach((l, i) => {
    if (i === 0) return
    const before = CUPS_LEVELS[i - 1]!
    assert.ok(l.swapCount > before.swapCount && l.swapMs <= before.swapMs && l.gapMs <= before.gapMs, `giro ${i + 1} più difficile`)
    assert.ok(l.swapMs >= 200, 'uno scambio si vede sempre')
  })
  assert.deepEqual(
    CUPS_LIMITS_MS.map((ms, i) => ms - answerStart(CUPS_LEVELS[i]!)),
    CUPS_LEVELS.map((l) => l.answerMs),
  )
})

test('in gara: un giro alla volta, mandato solo quando comincia', async () => {
  const s = await setup({ games: [cupsGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca', 'sara')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<CupsData>
  assert.deepEqual([challenge.game.id, challenge.data], ['cilindri', null])
  const stored = s.ctx.daos.challenges.find(group.id, date)!.data as CupsData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<CupsView>
  assert.deepEqual([first.total, first.current?.view, first.current?.limitMs], [CUPS_LEVELS.length, viewOf(stored, 0), CUPS_LIMITS_MS[0]])
  assert.ok(!JSON.stringify(first).includes(JSON.stringify(stored.rounds[1]!.swaps)), 'del giro dopo non si sa niente')
  assert.equal(
    (await vale!.call('POST', `${attempt}/move`, { move: [0, 1] })).body.error.code,
    'INVALID_MOVE',
    'nel primo giro c’è solo la stella',
  )

  // Vale supera tre giri e nel quarto trova la stella ma non il cuore; Luca non tocca niente nel secondo.
  const right = stored.rounds.map(finalSlots)
  const heart = right[3]![1]!
  const miss = ([0, 1, 2] as Slot[]).find((s) => s !== heart && s !== right[3]![0])!
  const end = (await s.playRounds(vale!, group.id, [...right.slice(0, 3), [right[3]![0]!, miss]])).body as AttemptDto<CupsView>
  assert.deepEqual([end.finished, end.done.length], [true, 4], 'al primo errore la partita è finita')
  await s.playRounds(luca!, group.id, [right[0], [], right[2]])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<CupsData>
  assert.equal(seen.bestScore, null)
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.position, e.score, e.tiebreak, e.accuracy]),
    [
      ['vale', 1, 6, 0, 66],
      ['luca', 2, 1, 0, 20],
    ],
  )
})
