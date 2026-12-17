import assert from 'node:assert/strict'
import { test } from 'node:test'
import { suitcaseGame } from '../server/games/suitcase.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  bestSuitcase,
  cellsIn,
  cellsOf,
  countSuitcase,
  generateBox,
  generateSuitcaseData,
  levelsOf,
  packed,
  pointsOf,
  rotated,
  SHAPES,
  SUITCASE_LEVELS,
  SUITCASE_LIMITS_MS,
  suitcaseAccuracy,
  suitcaseMoveSchema,
  type Box,
  type SuitcaseData,
} from '../shared/suitcase.ts'
import { setup } from './setup.ts'

// Due barre da 4, un quadrato, una L, una U in una valigia 5 per 4: 20 caselle, ma i valori decidono.
const box: Box = {
  cols: 5,
  rows: 4,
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
  assert.equal(cellsOf(box, { piece: 0, rot: 0, x: 2, y: 0 }), null, 'la barra da 4 esce dalla valigia larga 5')
  assert.ok(cellsOf(box, { piece: 0, rot: 0, x: 1, y: 0 }))
})

test('la valigia: niente sovrapposizioni, niente pezzi ripetuti; il valore è la somma', () => {
  assert.equal(
    packed(box, [
      { piece: 2, rot: 0, x: 0, y: 0 },
      { piece: 3, rot: 0, x: 1, y: 0 },
    ]),
    null,
  )
  assert.equal(
    packed(box, [
      { piece: 2, rot: 0, x: 0, y: 0 },
      { piece: 2, rot: 0, x: 3, y: 0 },
    ]),
    null,
  )
  assert.deepEqual(
    packed(box, [
      { piece: 2, rot: 0, x: 0, y: 0 },
      { piece: 3, rot: 0, x: 2, y: 0 },
    ]),
    { value: 15, free: 12 },
  )
})

test('i punti: valore per 10 più i secondi interi rimasti, solo con almeno un pezzo dentro', () => {
  const two = [
    { piece: 2, rot: 0, x: 0, y: 0 },
    { piece: 3, rot: 0, x: 2, y: 0 },
  ]
  assert.deepEqual(pointsOf(box, 55_000, { placements: two, ms: 20_500 }), { value: 15, seconds: 34, points: 184 })
  assert.deepEqual(pointsOf(box, 55_000, { placements: two, ms: 55_000 }), { value: 15, seconds: 0, points: 150 })
  assert.deepEqual(pointsOf(box, 55_000, { placements: [], ms: 1_000 }), { value: 0, seconds: 0, points: 0 }, 'vuota e in fretta non vale')
  // Valere di più conta più del tempo: un punto di valore sono 10 secondi.
  const fast = pointsOf(box, 55_000, { placements: two.slice(0, 1), ms: 5_000 })!
  const slow = pointsOf(box, 55_000, { placements: two, ms: 50_000 })!
  assert.ok(slow.points > fast.points)
})

test('la partita: la somma delle tre valigie, a parità vince chi ha chiuso prima', () => {
  const data: SuitcaseData = { levels: [box, box, box] }
  const best = bestSuitcase(box).placements
  const at = (ms: number[]) => ({ levels: ms.map((m) => ({ placements: best, ms: m })) })
  const quick = countSuitcase(data, at([9_600, 9_600, 9_600]))!
  const slower = countSuitcase(data, at([10_000, 10_000, 10_000]))!
  assert.equal(quick.score, 3 * (26 * 10) + 30 + 45 + 60)
  assert.equal(quick.score, slower.score, 'i secondi interi sono gli stessi')
  assert.ok(quick.tiebreak > slower.tiebreak, 'lo spareggio guarda i millisecondi')
  assert.equal(countSuitcase(data, { levels: [{ placements: [{ piece: 9, rot: 0, x: 0, y: 0 }], ms: 0 }] }), null)
  assert.equal(suitcaseAccuracy(data, at([30_000, 30_000, 30_000])), 100, 'la precisione guarda solo il valore')
  assert.equal(suitcaseAccuracy(data, { levels: [{ placements: best, ms: 0 }] }), 33)
})

test('il massimo è la combinazione migliore che entra davvero', () => {
  const best = bestSuitcase(box)
  // Il quadrato (9), la U (8), la L (6) e una barra (3) stanno insieme: 26; le due barre insieme non entrano con gli altri.
  assert.equal(best.value, 26)
  assert.equal(packed(box, best.placements)!.value, 26)
})

test('le tre valigie generate: sempre più grandi, con più pezzi, e non entrano mai tutti', () => {
  for (let i = 0; i < 8; i++) {
    const data = generateSuitcaseData()
    assert.equal(data.levels.length, 3)
    for (const [level, b] of data.levels.entries()) {
      const { cols, rows, count } = SUITCASE_LEVELS[level]!
      assert.deepEqual([b.cols, b.rows, b.pieces.length], [cols, rows, count])
      const area = b.pieces.reduce((s, p) => s + p.cells.length, 0)
      assert.ok(area > cellsIn(b))
      const best = bestSuitcase(b)
      assert.ok(best.placements.length >= Math.min(3, count - 2) && best.placements.length < count)
      assert.ok(b.pieces.every((p) => p.value >= 2 && p.value <= 9))
    }
    assert.ok(cellsIn(data.levels[0]!) < cellsIn(data.levels[1]!) && cellsIn(data.levels[1]!) < cellsIn(data.levels[2]!))
  }
  assert.equal(generateBox(0).pieces.length, 4)
  assert.ok(SUITCASE_LIMITS_MS[0]! < SUITCASE_LIMITS_MS[1]! && SUITCASE_LIMITS_MS[1]! < SUITCASE_LIMITS_MS[2]!)
})

test('le sfide nate con una valigia sola si leggono ancora', () => {
  const old = { pieces: box.pieces } as unknown as SuitcaseData
  assert.deepEqual(levelsOf(old), [{ cols: 5, rows: 4, pieces: box.pieces }])
  const best = bestSuitcase(box).placements
  assert.deepEqual(countSuitcase(old, { placements: best } as never), { score: 260, tiebreak: 0 })
})

test('le mosse: al massimo tre valigie, e nessun tempo fuori misura', () => {
  assert.ok(suitcaseMoveSchema.safeParse({ levels: [{ placements: [], ms: 0 }] }).success)
  assert.ok(!suitcaseMoveSchema.safeParse({ levels: [{ placements: [], ms: -1 }] }).success)
  assert.ok(!suitcaseMoveSchema.safeParse({ levels: Array(4).fill({ placements: [], ms: 0 }) }).success)
})

test('in gara: tre valigie, il tempo lo misura il server, una valigia impossibile è rifiutata', async () => {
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
  const bests = stored.levels.map((b) => bestSuitcase(b))

  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<Box>
  assert.deepEqual([first.total, first.current?.limitMs], [3, SUITCASE_LIMITS_MS[0]])
  assert.equal(first.current?.view.pieces.length, 4, 'si vede solo la prima valigia')
  const overlapping = [
    { piece: 0, rot: 0, x: 0, y: 0 },
    { piece: 1, rot: 0, x: 0, y: 0 },
  ]
  assert.equal((await vale!.call('POST', `${attempt}/move`, { move: { placements: overlapping, ms: 0 } })).status, 422)
  // Vale chiude dopo 10,4 secondi ma dice di averne messi zero: conta il tempo del server.
  s.clock.advance(10_400)
  const after = (await vale!.call('POST', `${attempt}/move`, { move: { placements: bests[0]!.placements, ms: 0 } })).body as AttemptDto<Box>
  const ms = (after.done[0]!.move as { ms: number }).ms
  assert.ok(ms >= 10_400 && ms < 10_900, `il server ha contato ${ms} ms`)
  for (const level of [1, 2]) {
    await vale!.call('POST', `${attempt}/next`, {})
    s.clock.advance(19_500)
    await vale!.call('POST', `${attempt}/move`, { move: { placements: bests[level]!.placements, ms: 0 } })
  }
  // Luca lascia scadere il tempo con un pezzo solo in ogni valigia.
  await s.playRounds(
    luca!,
    group.id,
    bests.map((b) => ({ placements: b.placements.slice(0, 1), ms: 0 })),
  )

  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<SuitcaseData>
  assert.equal(seen.bestScore, null, 'con il tempo non c’è un massimo')
  const value = bests.reduce((sum, b) => sum + b.value, 0)
  const seconds =
    Math.floor((SUITCASE_LIMITS_MS[0]! - 10_400) / 1000) +
    (SUITCASE_LIMITS_MS[1]! - 20_000) / 1000 +
    (SUITCASE_LIMITS_MS[2]! - 20_000) / 1000
  const valeEntry = seen.entries.find((e) => e.player.name === 'vale')!
  assert.equal(valeEntry.score, value * 10 + seconds)
  assert.equal(valeEntry.accuracy, 100)
  const lucaEntry = seen.entries.find((e) => e.player.name === 'luca')!
  const lucaValue = stored.levels.reduce((sum, b, i) => sum + b.pieces[bests[i]!.placements[0]!.piece]!.value, 0)
  assert.equal(lucaEntry.score, lucaValue * 10, 'allo zero non restano secondi')
  assert.ok(lucaEntry.accuracy < 100)
  assert.equal(seen.entries[0]!.player.name, 'vale')
})
