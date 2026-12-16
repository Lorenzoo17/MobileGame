import assert from 'node:assert/strict'
import { test } from 'node:test'
import { suitcaseGame } from '../server/games/suitcase.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  bestSuitcase,
  CELLS,
  cellsOf,
  countSuitcase,
  generateSuitcaseData,
  packed,
  rotated,
  SHAPES,
  SUITCASE_LIMIT_MS,
  suitcaseAccuracy,
  type SuitcaseData,
} from '../shared/suitcase.ts'
import { setup } from './setup.ts'

// Due barre da 4 (righe 0 e 1), un quadrato, una L, una T: 4+4+4+4+4 = 20 caselle, ma i valori decidono.
const data: SuitcaseData = {
  pieces: [
    { cells: SHAPES[3]!, value: 3 },
    { cells: SHAPES[3]!, value: 3 },
    { cells: SHAPES[2]!, value: 9 },
    { cells: SHAPES[4]!, value: 6 },
    { cells: SHAPES[8]!, value: 8 },
  ],
}

test('le rotazioni girano il pezzo e lo rimettono nell’angolo; quattro quarti tornano all’inizio', () => {
  const l = SHAPES[4]!
  assert.deepEqual(rotated(l, 4), rotated(l, 0))
  assert.deepEqual(rotated(SHAPES[3]!, 1), [
    [0, 0],
    [0, 1],
    [0, 2],
    [0, 3],
  ])
  assert.deepEqual(cellsOf(data, { piece: 0, rot: 0, x: 2, y: 0 }), null, 'la barra da 4 esce dalla valigia larga 5')
})

test('la valigia: niente sovrapposizioni, niente pezzi ripetuti; vale la somma, a parità più caselle libere', () => {
  assert.equal(
    packed(data, [
      { piece: 2, rot: 0, x: 0, y: 0 },
      { piece: 3, rot: 0, x: 1, y: 0 },
    ]),
    null,
  )
  assert.equal(
    packed(data, [
      { piece: 2, rot: 0, x: 0, y: 0 },
      { piece: 2, rot: 0, x: 3, y: 0 },
    ]),
    null,
  )
  assert.deepEqual(
    countSuitcase(data, {
      placements: [
        { piece: 2, rot: 0, x: 0, y: 0 },
        { piece: 3, rot: 0, x: 2, y: 0 },
      ],
    }),
    { score: 15, tiebreak: CELLS - 8 },
  )
  assert.deepEqual(countSuitcase(data, { placements: [] }), { score: 0, tiebreak: CELLS })
})

test('il massimo è la combinazione migliore che entra davvero', () => {
  const best = bestSuitcase(data)
  // Il quadrato (9), la U (8), la L (6) e una barra (3) stanno insieme: 26; le due barre insieme non entrano con gli altri.
  assert.equal(best.value, 26)
  assert.equal(countSuitcase(data, { placements: best.placements })!.score, 26)
  assert.equal(suitcaseAccuracy(23, 23), 100)
  assert.equal(suitcaseAccuracy(15, 23), 65)
})

test('i premi generati: non entrano tutti, e la valigia migliore ne tiene almeno tre', () => {
  for (let i = 0; i < 20; i++) {
    const d = generateSuitcaseData()
    assert.equal(d.pieces.length, 5)
    const area = d.pieces.reduce((s, p) => s + p.cells.length, 0)
    assert.ok(area > CELLS)
    const best = bestSuitcase(d)
    assert.ok(best.placements.length >= 3 && best.placements.length < 5)
    assert.equal(countSuitcase(d, { placements: best.placements })!.score, best.value)
    assert.ok(d.pieces.every((p) => p.value >= 2 && p.value <= 9))
  }
  const practice = generateSuitcaseData(Math.random, 4)
  assert.equal(practice.pieces.length, 4)
})

test('in gara: i premi si vedono quando comincia; una valigia impossibile è rifiutata', async () => {
  const s = await setup({ games: [suitcaseGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca', 'sara')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<SuitcaseData>
  assert.deepEqual([challenge.game.id, challenge.data], ['valigia', null])
  const stored = s.ctx.daos.challenges.find(group.id, date)!.data as SuitcaseData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<SuitcaseData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, SUITCASE_LIMIT_MS])
  const overlapping = [
    { piece: 0, rot: 0, x: 0, y: 0 },
    { piece: 1, rot: 0, x: 0, y: 0 },
  ]
  assert.equal((await vale!.call('POST', `${attempt}/move`, { move: overlapping })).status, 422)
  const best = bestSuitcase(stored)
  assert.equal((await vale!.call('POST', `${attempt}/move`, { move: best.placements })).status, 200)
  await s.playRounds(luca!, group.id, [best.placements.slice(0, 1)])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<SuitcaseData>
  assert.equal(seen.bestScore, best.value)
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.accuracy === 100]),
    [
      ['vale', true],
      ['luca', false],
    ],
  )
})
