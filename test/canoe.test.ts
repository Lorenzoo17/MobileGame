import assert from 'node:assert/strict'
import { test } from 'node:test'
import { canoeGame } from '../server/games/canoe.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableCanoe,
  advance,
  bedAt,
  CANOE_LIMIT_MS,
  canoeAccuracy,
  canoeMoveSchema,
  countCanoe,
  currentAt,
  descend,
  FLOW,
  generateCanoeData,
  hitOf,
  LENGTH,
  MAX_STROKES,
  MIN_GAP,
  NODE,
  obstacleX,
  paddle,
  riverRules,
  SOURCE,
  START,
  TICK_MS,
  type CanoeData,
  type Obstacle,
  type Side,
} from '../shared/canoe.ts'
import { setup } from './setup.ts'

/** Un fiume dritto e largo, con gli ostacoli che servono alla prova. */
const straight = (obstacles: Obstacle[] = [], half = 4): CanoeData => ({
  river: Array.from({ length: (LENGTH + 80) / NODE }, (): [number, number] => [0, half]),
  obstacles,
})

test('la canoa scende da sola, gira verso il lato toccato e poi si raddrizza', () => {
  const after = (side: Side | 0) => {
    let canoe = advance(straight(), START, side)
    for (let i = 0; i < 40; i++) canoe = advance(straight(), canoe)
    return canoe
  }
  assert.ok(after(0).y > 0.5 && after(0).x === 0)
  assert.ok(after(-1).x < 0 && after(-1).angle < 0 && after(1).x > 0)
  let canoe = after(1)
  for (let i = 0; i < 300; i++) canoe = advance(straight(), canoe)
  assert.ok(Math.abs(canoe.angle) < 0.05, 'torna dritta')
})

test('si sbatte contro sponde, sassi, tronchi e papere', () => {
  const still = (data: CanoeData) => descend(data, { strokes: [] })
  for (const kind of ['sasso', 'tronco', 'papera'] as const) {
    const { hit, trace } = still(straight([{ kind, x: 0, y: 30, half: 0.6 }]))
    assert.equal(hit, kind)
    assert.ok(trace.at(-1)!.y > 27 && trace.at(-1)!.y < 29)
  }
  assert.equal(still(straight([{ kind: 'sasso', x: 2, y: 30, half: 0.6 }])).hit, null, 'di lato si passa')
  assert.equal(still(straight([{ kind: 'tronco', x: 2, y: 30, half: 1.9 }])).hit, 'tronco', 'il tronco è lungo')
  assert.equal(descend(straight(), { strokes: [10, 10, 10, 10] }).hit, 'sponda')
  assert.equal(hitOf(straight(), { ...START, y: 50, x: 3.3 }), null)
  assert.equal(hitOf(straight(), { ...START, y: 50, x: 3.7 }), 'sponda')
  const duck: Obstacle = { kind: 'papera', x: 1, y: 30, half: 0.4, swing: 1, phase: 0 }
  const seen = Array.from({ length: 240 }, (_, t) => obstacleX(duck, t))
  assert.ok(Math.min(...seen) < 0.05 && Math.max(...seen) > 1.95, 'la papera va avanti e indietro')
})

test('fiumi a caso: sempre più veloci e stretti, ma si scendono fino in fondo', () => {
  const speed = (y: number) => currentAt({ flow: FLOW }, y)
  assert.ok(speed(150) > speed(0) * 1.5 && speed(1_000) > speed(150))
  // I fiumi nati prima che la corrente stesse nei dati tengono la loro: le discese già fatte non cambiano.
  assert.equal(currentAt({}, 0), 3.4)
  const [near, far] = [riverRules(30), riverRules(500)]
  assert.ok(far.half < near.half && far.every < near.every && far.passage < near.passage && far.bend > near.bend)
  for (let i = 0; i < 8; i++) {
    const data = generateCanoeData()
    const move = paddle(data)
    assert.deepEqual(countCanoe(data, move), { score: LENGTH, tiebreak: 0 })
    assert.ok(canoeMoveSchema.safeParse(move).success && move.strokes.length < MAX_STROKES)
    assert.ok(descend(data, move).trace.length * TICK_MS < CANOE_LIMIT_MS)
    assert.ok(data.obstacles.length > 80)
    for (const { y } of data.obstacles) assert.ok(y >= 18, 'i primi metri sono liberi')
    assert.deepEqual(data.flow, FLOW)
    assert.ok(data.river.length * NODE + SOURCE > LENGTH + 40, 'il letto si vede anche oltre la fine')
    assert.equal(bedAt(data, 0).center, 0)
    assert.ok(countCanoe(data, { strokes: [] })!.score < 200, 'chi non pagaia mai sbatte presto')
  }
  // Sempre gli stessi numeri a caso: la generazione deve comunque finire.
  for (const stuck of [0, 0.5, 0.999]) assert.ok(generateCanoeData(() => stuck).river.length > 0)
})

test('ogni metro è un punto, a parità contano i centimetri; le pagaiate impossibili no', () => {
  const data = generateCanoeData()
  const move = paddle(data, 120)
  const end = descend(data, move).trace.at(-1)!
  assert.deepEqual(countCanoe(data, move), { score: Math.floor(end.y), tiebreak: Math.floor((end.y % 1) * 100) })
  assert.equal(acceptableCanoe(data, move, end.tick * TICK_MS), true)
  assert.equal(acceptableCanoe(data, move, end.tick * TICK_MS - 2_000), false, 'non può essere già lì')
  assert.equal(countCanoe(data, { strokes: [20, MIN_GAP - 1] }), null, 'troppo vicine')
  for (const strokes of [[0], [1.5], Array.from({ length: MAX_STROKES + 1 }, () => 9)])
    assert.equal(canoeMoveSchema.safeParse({ strokes }).success, false)
  const longest = JSON.stringify({ move: { strokes: Array.from({ length: MAX_STROKES }, () => -14) } })
  assert.ok(longest.length < 10_000, 'sta in un invio')
  assert.deepEqual([0, 30, 90, 180, 319, 320, 900].map(canoeAccuracy), [0, 20, 50, 80, 99, 100, 100])
})

test('in gara: un turno solo, e la discesa la rifà il server', async () => {
  const s = await setup({ games: [canoeGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<CanoeData>
  assert.deepEqual([challenge.game.id, challenge.data], ['canoa', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as CanoeData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<CanoeData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, CANOE_LIMIT_MS])
  const move = paddle(data, 150)
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'centocinquanta metri in un istante')
  s.clock.advance(Math.ceil(descend(data, move).trace.length * TICK_MS) + 1_300)
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<CanoeData>
  assert.equal(done.finished, true)
  // Luca non tocca mai la pagaia.
  await s.playRounds(luca!, group.id, [{ strokes: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<CanoeData>
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.score]),
    [
      ['vale', countCanoe(data, move)!.score],
      ['luca', countCanoe(data, { strokes: [] })!.score],
    ],
  )
})
