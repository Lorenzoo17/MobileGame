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
  MAX_FOUND,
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
})

test('punti: un premio trovato vale uno, massimo 5; a parità contano quelli dell’ultimo giro', () => {
  const right = data.rounds.map(finalSlots)
  assert.deepEqual(countCups(data, { picks: right }), { score: 5, tiebreak: 2 })
  assert.equal(MAX_FOUND, 5)
  const lastWrong = right.map((p, i) => (i === 2 ? [] : p))
  const firstWrong = right.map((p, i) => (i === 0 ? [((p[0]! + 1) % 3) as Slot] : i === 1 ? p.slice(0, 1) : p))
  assert.deepEqual(countCups(data, { picks: lastWrong }), { score: 3, tiebreak: 0 })
  assert.deepEqual(countCups(data, { picks: firstWrong }), { score: 3, tiebreak: 2 }, 'stessi premi, ma più nell’ultimo giro')
  assert.equal(cupsAccuracy(5), 100)
  assert.equal(cupsAccuracy(3), 60)
  assert.ok(!cupsMoveSchema.safeParse({ picks: [[0], [1, 1], []] }).success, 'due volte lo stesso cilindro')
  assert.ok(!cupsMoveSchema.safeParse({ picks: [[0], [1, 2, 0], []] }).success)
})

test('giri generati: 3, 4 e 5 scambi più veloci, la stella si muove davvero, mai due scambi uguali di fila', () => {
  for (let i = 0; i < 300; i++) {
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
  assert.ok(CUPS_LEVELS[0]!.swapMs > CUPS_LEVELS[2]!.swapMs)
  assert.deepEqual(
    CUPS_LIMITS_MS.map((ms, i) => ms - answerStart(CUPS_LEVELS[i]!)),
    CUPS_LEVELS.map((l) => l.answerMs),
  )
  assert.ok(CUPS_LIMITS_MS.reduce((a, b) => a + b) < 45_000)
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
  assert.deepEqual([first.total, first.current?.view, first.current?.limitMs], [3, viewOf(stored, 0), CUPS_LIMITS_MS[0]])
  assert.ok(!JSON.stringify(first).includes(JSON.stringify(stored.rounds[1]!.swaps)), 'del giro dopo non si sa niente')
  assert.equal(
    (await vale!.call('POST', `${attempt}/move`, { move: [0, 1] })).body.error.code,
    'INVALID_MOVE',
    'nel primo giro c’è solo la stella',
  )

  const right = stored.rounds.map(finalSlots)
  await s.playRounds(vale!, group.id, right)
  await s.playRounds(luca!, group.id, [right[0], [], null])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<CupsData>
  assert.equal(seen.bestScore, 5)
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.position, e.score, e.tiebreak, e.accuracy]),
    [
      ['vale', 1, 5, 2, 100],
      ['luca', 2, 1, 0, 20],
    ],
  )
})
