import assert from 'node:assert/strict'
import { test } from 'node:test'
import { roadGame } from '../server/games/road.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableRoad,
  aheadOf,
  countRoad,
  drive,
  generateRoadData,
  KINDS,
  LENGTH,
  MAX_TURNS,
  PACE,
  playRoad,
  ROAD_LIMIT_MS,
  roadAccuracy,
  roadMoveSchema,
  sideOf,
  speedAt,
  START,
  step,
  TICK_MS,
  VIEW,
  type Lane,
  type Obstacle,
  type RoadData,
} from '../shared/road.ts'
import { setup } from './setup.ts'

const road = (...obstacles: Obstacle[]): RoadData => ({ obstacles, pace: { start: 20, gain: 0, half: 1 } })

test('la macchina va nella corsia scelta in un attimo, e lì si ferma', () => {
  let trip = START
  for (let i = 0; i < 8; i++) trip = step(road(), trip, 2)
  assert.equal(trip.x, 2, 'una corsia in poco più di un decimo di secondo')
  for (let i = 0; i < 16; i++) trip = step(road(), trip, 0)
  assert.equal(trip.x, 0)
  assert.ok(Math.abs(trip.y - (24 * 20) / 60) < 1e-9)
  assert.ok(speedAt(PACE, 0) < speedAt(PACE, 500) && speedAt(PACE, 500) < speedAt(PACE, 5_000), 'sempre più veloce')
})

test('si sbatte solo contro quello che sta nella propria corsia', () => {
  const inFront = road(['coni', 1, 50])
  const crash = drive(inFront, { turns: [] })
  assert.equal(crash.hit, 'coni')
  assert.ok(crash.y > 46 && crash.y < 50, `${crash.y}`)
  assert.equal(drive(inFront, { turns: [30 * 4 + 2] }).hit, null)
  // All’ultimo momento: un decimo prima basta, a cose fatte no.
  assert.equal(drive(inFront, { turns: [131 * 4 + 2] }).hit, null)
  assert.equal(drive(inFront, { turns: [142 * 4 + 2] }).hit, 'coni')
  // Il furgone lo si raggiunge più tardi di quanto sembra, il pallone prima: ma sempre al punto segnato.
  for (const kind of ['furgone', 'pallone'] as const) {
    const obstacle: Obstacle = [kind, 1, 200]
    assert.equal(aheadOf(obstacle, 100), 100 * KINDS[kind].closing)
    assert.equal(drive(road(obstacle), { turns: [] }).hit, kind)
  }
})

test('il taxi avvisa, poi cambia corsia prima di arrivarci', () => {
  const taxi: Obstacle = ['taxi', 2, 200, 1]
  const pace = road().pace
  assert.equal(sideOf(taxi, 100, pace), 1)
  const middle = sideOf(taxi, 175, pace)
  assert.ok(middle > 1 && middle < 2)
  assert.equal(sideOf(taxi, 190, pace), 2)
  assert.equal(drive(road(taxi), { turns: [] }).hit, null, 'dietro di lui si è liberato')
  assert.equal(drive(road(taxi), { turns: [2] }).hit, 'taxi')
})

test('ogni strada si può fare tutta, e nessun ostacolo ne attraversa un altro', () => {
  for (let n = 0; n < 40; n++) {
    const data = generateRoadData()
    assert.equal(drive(data, playRoad(data)).y >= LENGTH, true, 'chi non sbaglia arriva in fondo')
    const { obstacles } = data
    assert.ok(obstacles[0]![2] > PACE.start * 1.9, 'due secondi per capire')
    for (const [i, [, lane, meet]] of obstacles.entries()) {
      if (i) assert.ok(obstacles[i - 1]![2] <= meet, 'in ordine di strada')
      const row = obstacles.filter((o) => o[2] === meet)
      assert.ok(row.length < 3 && row.filter((o) => o[1] === lane).length === 1)
    }
    // Quelli della stessa corsia, quando si vedono, tengono l’ordine.
    for (const lane of [0, 1, 2]) {
      const queue = obstacles.filter(([, l, , from]) => l === lane || from === lane)
      for (const [i, near] of queue.entries()) {
        const far = queue[i + 1]
        for (let y = near[2] - 100; far && y < near[2]; y += 5)
          if (aheadOf(near, y) < VIEW && aheadOf(far, y) < VIEW) assert.ok(aheadOf(far, y) > aheadOf(near, y))
      }
    }
    assert.ok(JSON.stringify(data).length < 40_000)
  }
})

test('chi è più svelto va più lontano; chi sta fermo, poco', () => {
  const middle = (think: number, shake: number, slip: number) =>
    Array.from({ length: 25 }, () => {
      const data = generateRoadData()
      return drive(data, playRoad(data, Infinity, { think, shake, slip })).y
    }).sort((a, b) => a - b)[12]!
  const novice = middle(0.65, 0.18, 0.03)
  const expert = middle(0.26, 0.05, 0.003)
  assert.ok(novice > 250 && expert > novice * 2, `${novice} ${expert}`)
  for (const lane of [0, 1, 2] as Lane[]) {
    const idle = Array.from({ length: 25 }, () => drive(generateRoadData(), { turns: lane === 1 ? [] : [lane] }).y).sort((a, b) => a - b)
    assert.ok(idle[12]! < 200, `sempre nella corsia ${lane}: ${idle[12]}`)
  }
  assert.deepEqual([0, 400, 1_300, 3_000, 5_999, 6_000, 9_000].map(roadAccuracy), [0, 20, 50, 80, 99, 100, 100])
})

test('i tocchi impossibili no, e un viaggio lungo sta in un invio', () => {
  const data = generateRoadData()
  const move = playRoad(data, 600)
  const end = drive(data, move)
  assert.deepEqual(countRoad(data, move), { score: Math.floor(end.y), tiebreak: 0 }, 'stessi metri, pari merito')
  assert.equal(acceptableRoad(data, move, end.tick * TICK_MS), true)
  assert.equal(acceptableRoad(data, move, end.tick * TICK_MS - 2_000), false, 'non può essere già lì')
  assert.ok(countRoad(data, { turns: [2, 40 * 4, 4 + 1] }))
  assert.equal(countRoad(data, { turns: [1] }), null, 'un cambio che non cambia niente')
  assert.equal(countRoad(data, { turns: [3] }), null, 'una quarta corsia')
  assert.equal(countRoad(data, { turns: [42, 0] }), null, 'due cambi nello stesso scatto')
  for (const turns of [[-1], [1.5], Array.from({ length: MAX_TURNS + 1 }, () => 9)])
    assert.equal(roadMoveSchema.safeParse({ turns }).success, false)
  // Più cambi possibile in tutto il tempo che c'è: il peggio che può partire da un telefono.
  const steady = Array.from({ length: MAX_TURNS }, () => Math.floor(ROAD_LIMIT_MS / TICK_MS / MAX_TURNS) * 4 + 1)
  assert.ok(JSON.stringify({ move: { turns: steady } }).length < 10_000)
})

test('in gara: un turno solo, e il viaggio lo rifà il server', async () => {
  const s = await setup({ games: [roadGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<RoadData>
  assert.deepEqual([challenge.game.id, challenge.data], ['strada', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as RoadData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<RoadData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, ROAD_LIMIT_MS])
  const move = playRoad(data, 500)
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'mezzo chilometro in un istante')
  s.clock.advance(Math.ceil(drive(data, move).tick * TICK_MS) + 1_500)
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<RoadData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ turns: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<RoadData>
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.score]),
    [
      ['vale', countRoad(data, move)!.score],
      ['luca', countRoad(data, { turns: [] })!.score],
    ],
  )
})
