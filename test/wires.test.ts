import assert from 'node:assert/strict'
import { test } from 'node:test'
import { wiresGame } from '../server/games/wires.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableWires,
  answerAt,
  countWires,
  crossedAt,
  generateLevel,
  generateWiresData,
  GRACE_MS,
  isRight,
  LEVELS,
  NEXT_MS,
  pathOf,
  piecesOf,
  planOf,
  playWires,
  replay,
  START_MS,
  wiresAccuracy,
  wiresLimitMs,
  wiresMoveSchema,
  type Level,
  type WiresData,
} from '../shared/wires.ts'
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
const DAYS = Array.from({ length: 25 }, (_, i) => generateWiresData(seeded(i)))

/** Un quadro piccolo fatto a mano: tre fili, uno scambio e un interruttore. */
const small = (every = 0, crossed = false): Level => ({
  parts: ['ventola', 'stella', 'robot'],
  target: 0,
  rows: [{ swaps: [[0, 1]] }, { swaps: [], lever: { at: 1, crossed, every } }],
  colors: [0, 0, 1, 0, 1],
  ms: 5_000,
})

test('ogni quadro è fatto bene: colonne giuste, un filo per presa, niente che si sovrappone', () => {
  for (const { levels } of DAYS) {
    assert.equal(levels.length, LEVELS)
    for (const [n, level] of levels.entries()) {
      const { parts, rows, colors, target } = level
      assert.equal(new Set(parts).size, parts.length, 'pezzi tutti diversi')
      assert.ok(target >= 0 && target < parts.length)
      assert.equal(parts.length, planOf(n).wires)
      assert.equal(rows.filter((r) => r.lever).length, planOf(n).levers)
      for (const { swaps, lever } of rows) {
        const used = [...swaps.flat(), ...(lever ? [lever.at, lever.at + 1] : [])]
        assert.equal(new Set(used).size, used.length)
        assert.ok(used.every((c) => c >= 0 && c < parts.length))
        if (lever) for (const [a, b] of swaps) assert.ok(b < lever.at || a > lever.at + 1, 'nessun filo passa sull’interruttore')
      }
      assert.equal(colors.length, piecesOf(parts.length, rows).length)
      for (const t of [0, 1_700, 3_300]) {
        const ends = parts.map((_, i) => pathOf(level, i, t).at(-1))
        assert.equal(new Set(ends).size, parts.length)
      }
    }
  }
  for (const stuck of [0, 0.5, 0.999]) assert.equal(generateWiresData(() => stuck).levels.length, LEVELS)
})

test('i tratti disegnati seguono la corrente, anche dentro agli interruttori', () => {
  for (const { levels } of DAYS) {
    for (const { parts, rows, target } of levels) {
      // La strada con tutti gli interruttori dritti è la stessa dei tratti di filo messi in fila.
      const straight = rows.map((r) => (r.lever ? { ...r, lever: { ...r.lever, crossed: false, every: 0 } } : r))
      const path = pathOf({ parts, rows: straight, target, colors: [], ms: 0 }, target, 0)
      const pieces = piecesOf(parts.length, rows)
      let piece = pieces[target]!
      for (const [r, column] of path.entries()) {
        while (piece.to < r) piece = pieces.find((p) => p.from === piece.to && p.columns[0] === piece.columns.at(-1))!
        assert.equal(piece.columns[r - Math.ceil(piece.from)], column)
      }
    }
  }
})

test('non si tira mai a indovinare: sotto un coperchio i colori sono tutti diversi, e il colore da solo non basta', () => {
  let covers = 0
  let plain = 0
  for (const { levels } of DAYS) {
    for (const [n, { parts, rows, colors, target }] of levels.entries()) {
      const pieces = piecesOf(parts.length, rows)
      assert.ok(colors.slice(0, parts.length).filter((c) => c === colors[target]).length >= 2, 'un altro filo ha lo stesso colore')
      for (const [r, { cover, swaps, lever }] of rows.entries()) {
        if (!cover) continue
        covers++
        const [from, to] = cover
        assert.ok(swaps.some(([a, b]) => a === from && b === to))
        assert.ok(!lever || to < lever.at || from > lever.at + 1)
        const under = pieces.flatMap((p, i) => {
          const column = p.from <= r && p.to > r ? p.columns[r - Math.ceil(p.from)]! : -1
          return column >= from && column <= to ? [colors[i]] : []
        })
        assert.equal(under.length, to - from + 1)
        assert.equal(new Set(under).size, under.length)
      }
      if (n < 3) plain += rows.filter((r) => r.cover ?? r.lever).length
    }
  }
  assert.equal(plain, 0, 'i primi quadri sono solo fili')
  assert.ok(covers > DAYS.length * LEVELS * 1.4)
})

test('l’interruttore manda dove si vede, e chi taglia appena dopo lo scatto ha ragione lo stesso', () => {
  assert.equal(answerAt(small(), 0), 1)
  assert.equal(answerAt(small(0, true), 0), 2)
  const moving = small(2_000)
  assert.deepEqual(
    [0, 1_999, 2_000, 3_999, 4_000].map((t) => crossedAt(moving.rows[1]!.lever!, t)),
    [false, false, true, true, false],
  )
  assert.ok(isRight(moving, [1, 1_999]) && isRight(moving, [1, 2_000 + GRACE_MS - 1]) && !isRight(moving, [1, 2_000 + GRACE_MS]))
  assert.ok(isRight(moving, [2, 2_000]) && !isRight(moving, [2, 1_999]) && !isRight(moving, [0, 2_000]))
})

test('sempre più difficile, poco alla volta', () => {
  for (let n = 1; n < LEVELS; n++) {
    const [a, b] = [planOf(n - 1), planOf(n)]
    assert.equal(a.ms - b.ms, 130, 'la miccia si accorcia sempre dello stesso poco')
    for (const key of ['wires', 'rows', 'covers', 'levers', 'moving'] as const) assert.ok(b[key] - a[key] >= 0 && b[key] - a[key] <= 1)
  }
  assert.ok(planOf(LEVELS - 1).ms > 2_000)
  const means = [{ pace: 1.6, slip: 0.05 }, { pace: 1.25, slip: 0.03 }, { slip: 0.015 }, { pace: 0.8, slip: 0.006 }].map((skill, i) => {
    const random = seeded(50 + i)
    return DAYS.reduce((sum, data) => sum + replay(data, playWires(data, { ...skill, random }))!.passed / DAYS.length, 0)
  })
  assert.deepEqual([...means].sort((a, b) => a - b), means) // prettier-ignore
  assert.ok(wiresAccuracy(means[0]!) < 45 && wiresAccuracy(means[2]!) > 50 && wiresAccuracy(means[2]!) < 92)
  assert.deepEqual([wiresAccuracy(0), wiresAccuracy(LEVELS)], [0, 100])
})

test('contano i livelli, poi il tempo risparmiato; dopo un errore non si taglia più', () => {
  const data: WiresData = { levels: [small(), small(0, true), generateLevel(3, seeded(1))] }
  assert.deepEqual(countWires(data, { cuts: [] }), { score: 0, tiebreak: 0 })
  assert.deepEqual(countWires(data, { cuts: [[1, 2_000], [2, 1_000]] }), { score: 2, tiebreak: 7_000 }) // prettier-ignore
  assert.deepEqual(countWires(data, { cuts: [[1, 2_000], [1, 1_000]] }), { score: 1, tiebreak: 3_000 }) // prettier-ignore
  assert.equal(countWires(data, { cuts: [[0, 2_000], [2, 1_000]] }), null, 'continua dopo un errore') // prettier-ignore
  assert.equal(countWires(data, { cuts: [[1, 5_001]] }), null, 'oltre la miccia')
  assert.equal(countWires(data, { cuts: [[3, 100]] }), null, 'una presa che non c’è')
  for (const cuts of [[[-1, 0]], [[6, 0]], [[0, 0.5]], [[0, -1]], [[0]], [[0, 1, 2]]])
    assert.equal(wiresMoveSchema.safeParse({ cuts }).success, false)
  const quick = { cuts: [[1, 2_000], [2, 1_000]] as [number, number][] } // prettier-ignore
  const needed = START_MS + 2_000 + NEXT_MS + 1_000
  assert.ok(acceptableWires(data, quick, needed) && !acceptableWires(data, quick, needed - 1_501))
})

test('in gara: un turno solo, e i fili li ricontrolla il server', async () => {
  const s = await setup({ games: [wiresGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<WiresData>
  assert.deepEqual([challenge.game.id, challenge.data], ['filo', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as WiresData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<WiresData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, wiresLimitMs(data)])
  const move = { cuts: playWires(data, { random: seeded(2) }).cuts.slice(0, 5) }
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'cinque livelli in un istante')
  s.clock.advance(START_MS + move.cuts.reduce((sum, [, ms]) => sum + ms + NEXT_MS, 0))
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<WiresData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ cuts: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<WiresData>
  const scores = Object.fromEntries(seen.entries.map((e) => [e.player.name, e.score]))
  assert.deepEqual(scores, { vale: 5, luca: 0 })
})
