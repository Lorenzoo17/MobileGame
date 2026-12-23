import assert from 'node:assert/strict'
import { test } from 'node:test'
import { pipesGame } from '../server/games/pipes.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptablePipes,
  act,
  advance,
  countPipes,
  exitOf,
  generatePipesData,
  GUSH,
  GUSH_MS,
  LEVELS,
  movable,
  NEXT_MS,
  opening,
  PIPES_LIMIT_MS,
  pipesAccuracy,
  pipesMoveSchema,
  planOf,
  playLevel,
  playPipes,
  ready,
  replay,
  runLevel,
  solve,
  START_MS,
  type Level,
  type PipesData,
  type Step,
  type Tile,
} from '../shared/pipes.ts'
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
const DAYS = Array.from({ length: 25 }, (_, i) => generatePipesData(seeded(i)))

const CURVE: Tile = { kind: 'suDestra' }
const DOWN: Tile = { kind: 'giuSinistra' }
const STRAIGHT: Tile = { kind: 'dritto' }
const PEPPER: Tile = { kind: 'peperoncino' }
/** Due per due: si entra in alto a sinistra e si esce in basso a destra, passando per le caselle 0, 1 e 3. */
const small = (tiles: Tile[], covered: number[] = []): Level => ({
  rows: 2,
  cols: 2,
  from: 0,
  to: 1,
  tiles,
  covered,
  leadMs: 2_000,
  tubeMs: 1_000,
})
const good = small([CURVE, DOWN, PEPPER, STRAIGHT])

test('le macchine sono fatte bene, e una strada fino al bicchiere c’è sempre', () => {
  for (const { levels } of DAYS) {
    assert.equal(levels.length, LEVELS)
    for (const [n, level] of levels.entries()) {
      const { rows, cols, tiles, covered, from, to } = level
      const plan = planOf(n)
      assert.deepEqual([rows, cols, tiles.length], [plan.size, plan.size, plan.size ** 2])
      assert.ok(tiles.every(Boolean))
      assert.ok(from < cols / 2 && to >= cols / 2, 'il rubinetto ha il suo posto')
      assert.equal(tiles.filter((t) => t.kind === 'peperoncino').length, plan.peppers)
      assert.equal(tiles.filter((t) => t.trait === 'gelato').length, plan.cold)
      assert.ok(!covered.includes(from) && new Set(covered).size === covered.length)
      assert.ok(solve(level), `livello ${n + 1}`)
    }
  }
  for (const stuck of [0, 0.5, 0.999]) for (const level of generatePipesData(() => stuck).levels) assert.ok(solve(level))
})

test('lo sciroppo aspetta, riempie un tubo alla volta e arriva al bicchiere', () => {
  const start = opening(good)
  assert.equal(advance(good, start, 1_999), start)
  const flowing = advance(good, start, 3_500)
  assert.deepEqual(
    flowing.flow.map((f) => [f.cell, f.from, f.to, f.start, f.end]),
    [
      [0, 0, 1, 2_000, 3_000],
      [1, 3, 2, 3_000, 4_000],
    ],
  )
  assert.deepEqual(runLevel(good, [])!.over, { why: 'pieno', at: 5_000, cell: 3, side: 2 })
  assert.equal(exitOf(STRAIGHT, 1), null)
  // Andare tutto in una volta o a passettini è lo stesso.
  let slow = opening(good)
  for (let t = 0; t <= 5_000; t += 7) slow = advance(good, slow, t)
  assert.deepEqual(advance(good, slow, 5_000), advance(good, opening(good), 5_000))
})

test('si perde dove il tubo non combacia, fuori dalla macchina e sui peperoncini', () => {
  assert.deepEqual(runLevel(small([CURVE, STRAIGHT, DOWN, STRAIGHT]), [])!.over, { why: 'perdita', at: 3_000, cell: 0, side: 1 })
  assert.deepEqual(runLevel(small([DOWN, STRAIGHT, CURVE, STRAIGHT]), [])!.over, { why: 'perdita', at: 2_000, cell: null, side: 2 })
  assert.deepEqual(runLevel(small([STRAIGHT, DOWN, STRAIGHT, CURVE]), [])!.over, { why: 'perdita', at: 4_000, cell: 2, side: 2 })
  assert.deepEqual(runLevel(small([CURVE, PEPPER, DOWN, STRAIGHT], [1]), [])!.over, { why: 'peperoncino', at: 3_000, cell: 0, side: 1 })
})

test('si scambia solo quello che è scoperto, libero e senza sciroppo', () => {
  const level = small([CURVE, STRAIGHT, { kind: 'piano', trait: 'fisso' }, DOWN], [3])
  const start = opening(level)
  assert.equal(act(level, start, [100, 1, 3]), null, 'una è coperta')
  assert.equal(act(level, start, [100, 1, 1]), null, 'già scoperta')
  assert.equal(act(level, start, [100, 1, 2]), null, 'è avvitata')
  const open = act(level, start, [100, 3, 3])!
  const swapped = act(level, open, [200, 1, 3])!
  assert.deepEqual(swapped.tiles, [0, 3, 2, 1])
  assert.ok(ready(level, swapped) && !ready(level, open))
  assert.equal(movable(level, advance(level, swapped, 2_500), 0), false)
  assert.equal(act(level, swapped, [2_500, 0, 3]), null, 'c’è già lo sciroppo')
  assert.equal(runLevel(level, [[100, 3, 3], [200, 1, 3]])!.over.why, 'pieno') // prettier-ignore
  // Una casella coperta la scopre lo sciroppo passando, ma la strada non si dice pronta prima.
  const hidden = small([CURVE, DOWN, PEPPER, STRAIGHT], [1])
  assert.equal(ready(hidden, opening(hidden)), false)
  assert.equal(runLevel(hidden, [])!.over.why, 'pieno')
})

test('il rubinetto fa correre lo sciroppo senza salti; gelato e frizzante cambiano il passo', () => {
  assert.equal(runLevel(good, [[0, GUSH, GUSH]])!.over.at, GUSH_MS * 4)
  const half = act(good, opening(good), [2_500, GUSH, GUSH])!
  assert.ok(Math.abs((2_500 - half.start) / (half.end - half.start) - 0.5) < 0.01, 'il tubo resta pieno a metà')
  assert.equal(act(good, half, [2_510, GUSH, GUSH]), null)
  const cold = small([{ ...CURVE, trait: 'gelato' }, { ...DOWN, trait: 'frizzante' }, PEPPER, STRAIGHT])
  assert.equal(runLevel(cold, [])!.over.at, 2_000 + 1_800 + 500 + 1_000)
})

test('sempre più difficile, poco alla volta, e chi è più svelto arriva più lontano', () => {
  for (let n = 1; n < LEVELS; n++) {
    const [a, b] = [planOf(n - 1), planOf(n)]
    // Ogni livello toglie al massimo un decimo del tempo: nessun muro.
    assert.ok(a.leadMs >= b.leadMs && b.leadMs >= a.leadMs * 0.9 && a.tubeMs >= b.tubeMs && b.tubeMs >= a.tubeMs * 0.88)
    for (const key of ['size', 'peppers', 'bends'] as const) assert.ok(b[key] - a[key] >= 0 && b[key] - a[key] <= 1)
  }
  const means = [
    { pace: 2.1, slip: 0.3 },
    { pace: 1.5, slip: 0.2 },
    { pace: 1.1, slip: 0.1 },
    { pace: 0.8, slip: 0.05 },
  ].map((skill, i) => {
    const random = seeded(70 + i)
    return DAYS.reduce((sum, data) => sum + replay(data, playPipes(data, { ...skill, random }))!.passed / DAYS.length, 0)
  })
  assert.deepEqual([...means].sort((a, b) => a - b), means) // prettier-ignore
  assert.ok(means[2]! > 7 && means[2]! < 11)
  assert.deepEqual([pipesAccuracy(0), pipesAccuracy(14)], [0, 100])
  // Chi è alle prime armi supera comunque il quinto livello, e anche i più bravi non finiscono tutti allo stesso punto.
  assert.ok(means[1]! > 5 && means[3]! - means[2]! > 1.5)
  // Senza fare niente non si passa quasi mai.
  assert.ok(DAYS.filter((data) => runLevel(data.levels[0]!, [])!.over.why === 'pieno').length <= 1)
})

test('contano le granite, poi il tempo; le mosse impossibili non passano', () => {
  const data: PipesData = { levels: [good, small([CURVE, STRAIGHT, PEPPER, DOWN]), good] }
  const fast: Step[] = [[500, GUSH, GUSH]]
  const slow = countPipes(data, { levels: [[], []] })!
  const quick = countPipes(data, { levels: [fast, []] })!
  assert.ok(slow.score === 1 && quick.score === 1 && quick.tiebreak > slow.tiebreak)
  assert.equal(countPipes(data, { levels: [[], [[100, 1, 3]], fast] })!.score, 3)
  assert.equal(countPipes(data, { levels: [[], [], []] }), null, 'continua dopo una perdita')
  assert.equal(countPipes(data, { levels: [[[300, 0, 1], [200, 0, 1]]] }), null, 'indietro nel tempo') // prettier-ignore
  assert.equal(countPipes(data, { levels: [[[300, 0, 2]]] }), null, 'un peperoncino non si sposta')
  assert.equal(countPipes(data, { levels: [[[300, 0, 30]]] }), null, 'una casella che non c’è')
  assert.equal(countPipes(data, { levels: [[[9_000, 0, 1]]] }), null, 'a bicchiere pieno')
  for (const step of [
    [-1, 0, 1],
    [0.5, 0, 1],
    [0, 0, 37],
    [0, 1],
    [0, 1, 2, 3],
  ])
    // prettier-ignore
    assert.equal(pipesMoveSchema.safeParse({ levels: [[step]] }).success, false)
  const needed = START_MS + 5_000 + NEXT_MS + 100
  const move = { levels: [[], [[100, 1, 3]]] as Step[][] }
  assert.ok(acceptablePipes(data, { levels: [[], []] }, needed) && !acceptablePipes(data, move, 5_000))
})

test('in gara: un turno solo, e lo sciroppo lo fa scorrere di nuovo il server', async () => {
  const s = await setup({ games: [pipesGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<PipesData>
  assert.deepEqual([challenge.game.id, challenge.data], ['tubi', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as PipesData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<PipesData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, PIPES_LIMIT_MS])
  const skill = { pace: 0.6, random: seeded(3) }
  const move = { levels: [...data.levels.slice(0, 2).map((level) => playLevel(level, skill)), []] }
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'due granite in un istante')
  s.clock.advance(START_MS + replay(data, move)!.used + 2 * NEXT_MS)
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<PipesData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ levels: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<PipesData>
  const scores = Object.fromEntries(seen.entries.map((e) => [e.player.name, e.score]))
  assert.deepEqual(scores, { vale: countPipes(data, move)!.score, luca: 0 })
  assert.ok(scores.vale! >= 2)
})
