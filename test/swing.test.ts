import assert from 'node:assert/strict'
import { test } from 'node:test'
import { swingGame } from '../server/games/swing.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableSwing,
  begin,
  BODY,
  countSwing,
  flipPoints,
  fly,
  FLIGHT_TICKS,
  FROM,
  generateSwingData,
  hookAt,
  LENGTH,
  MAX_TURNS,
  PAD,
  playSwing,
  POINTS,
  pointsOf,
  POP_TICKS,
  REACH,
  START,
  step,
  SWING_LIMIT_MS,
  swingAccuracy,
  swingMoveSchema,
  targetOf,
  TICK_MS,
  TOP_SPEED,
  type Flight,
  type Happening,
  type Hook,
  type SwingData,
} from '../shared/swing.ts'
import { setup } from './setup.ts'

const dataOf = (hooks: Hook[], more: Partial<SwingData> = {}): SwingData => ({ hooks, hoops: [], pads: [], ...more })
/** Già in volo, da dove si vuole. */
const flying = (more: Partial<Flight>): Flight => ({ ...begin(), waiting: false, ...more })
/** Tanti scatti con il dito giù o su; dà tutto quello che è successo. */
function go(data: SwingData, f: Flight, held: boolean, ticks: number) {
  const news: Happening[] = []
  for (let i = 0; i < ticks && !f.over; i++) {
    step(data, f, held)
    news.push(...f.news)
  }
  return news
}

test('sulla pedana si aspetta; tenendo premuto si dondola, lasciando si vola', () => {
  const data = dataOf([['fisso', 4.6, 11.2]])
  const f = begin()
  go(data, f, false, 500)
  assert.deepEqual([f.tick, f.x, f.y], [0, START.x, START.y], 'finché non si tocca non succede niente')
  const news = go(data, f, true, 50)
  assert.deepEqual(news[0], { what: 'presa', hook: 0, flips: 0, points: 0 })
  assert.ok(Math.hypot(f.x - 4.6, f.y - 11.2) <= f.rope + 1e-6, 'la corda tiene')
  assert.ok(f.vx > 4)
  // Attaccati non si tocca mai terra e non si perde slancio.
  let far = 0
  for (let i = 0; i < 1_200; i++) {
    step(data, f, true)
    far = Math.max(far, f.x)
    assert.ok(!f.over && f.y > BODY + 0.4)
  }
  assert.ok(far > 9)
  assert.ok(go(data, f, false, 1).some((n) => n.what === 'lascia'))
  const [vx, vy] = [f.vx, f.vy]
  go(data, f, false, 10)
  assert.ok(f.over || (f.vx === vx && f.vy < vy), 'in aria conta solo la gravità')
  assert.ok(go(data, f, false, 400).some((n) => n.what === 'terra') && f.over, 'e chi tocca terra ha finito')
})

test('si prende l’appiglio più avanti fra quelli a portata; se non c’è, la mano resta tesa', () => {
  const data = dataOf([
    ['fisso', 10, 11],
    ['fisso', 17, 11],
    ['fisso', 40, 11],
  ])
  assert.equal(targetOf(data, flying({ x: 6, y: 7 })), 0)
  assert.equal(targetOf(data, flying({ x: 11, y: 8 })), 1)
  assert.equal(targetOf(data, flying({ x: 28, y: 8 })), null)
  assert.equal(targetOf(data, flying({ x: 10, y: 12 })), null, 'sopra all’anello non ci si aggancia')
  const f = flying({ x: 40 - REACH - 1, y: 9, vx: 9, vy: 5 })
  assert.equal(go(data, f, true, 1).length, 0)
  assert.ok(f.grasping)
  assert.ok(go(data, f, true, 40).some((n) => n.what === 'presa' && n.hook === 2))
})

test('ogni appiglio fa la sua parte: mobile, palloncino, elastico', () => {
  const moving: Hook = ['mobile', 20, 11, 2, 0, 4]
  const xs = Array.from({ length: 240 }, (_, t) => hookAt(moving, t)[0])
  assert.ok(Math.min(...xs) < 18.05 && Math.max(...xs) > 21.95 && Math.min(...xs) >= 18 && Math.max(...xs) <= 22)
  assert.ok(Math.abs(hookAt(moving, 240)[0] - xs[0]!) < 1e-9, 'e il giro ricomincia uguale')

  const balloon = dataOf([['breve', 20, 11]])
  const f = flying({ x: 16, y: 7, vx: 5 })
  assert.ok(!go(balloon, f, true, POP_TICKS).some((n) => n.what === 'scoppia'))
  assert.ok(go(balloon, f, true, 1).some((n) => n.what === 'scoppia'))
  assert.equal(f.hook, null)
  assert.equal(targetOf(balloon, { ...f, x: 17, y: 6 }), null, 'scoppiato: non si riprende')

  const top = (kind: 'fisso' | 'elastico') => {
    const data = dataOf([[kind, 20, 11]])
    const g = flying({ x: 14, y: 6, vx: 6 })
    go(data, g, true, 40)
    return go(data, g, false, 0) && Math.hypot(g.vx, g.vy)
  }
  assert.ok(top('elastico') > top('fisso') + 1, 'l’elastico lancia più forte')
})

test('cerchi di fila e capriole valgono sempre di più', () => {
  const data = dataOf([['fisso', 90, 11]], { hoops: [[10, 8], [12, 8], [14, 3], [16, 8]] }) // prettier-ignore
  const f = flying({ x: 9, y: 8, vx: 14, vy: 1.5 })
  const news = go(data, f, false, 34)
  assert.deepEqual(
    news.filter((n) => n.what === 'cerchio').map((n) => n.what === 'cerchio' && [n.row, n.points]),
    [
      [1, POINTS.hoop],
      [2, POINTS.hoop * 2],
      [1, POINTS.hoop],
    ],
  )
  assert.equal(pointsOf(f), Math.floor(f.x) + POINTS.hoop * 4)
  assert.deepEqual([0, 1, 2, 3].map(flipPoints), [0, 10, 30, 60])

  // Le capriole si contano quando ci si aggancia, ma non sullo stesso appiglio di prima.
  const rings = dataOf([['fisso', 90, 11]])
  const turning = (last: number) => {
    const g = flying({ x: 86, y: 7, vx: 5, spin: 2.1, last })
    go(rings, g, true, 1)
    return [g.flips, g.extra]
  }
  assert.deepEqual(turning(-1), [2, 30])
  assert.deepEqual(turning(0), [0, 0])
})

test('il trampolino salva e rilancia; accanto si cade', () => {
  const data = dataOf([['fisso', 200, 11]], { pads: [50] })
  const f = flying({ x: 48, y: 5, vx: 2 })
  const news = go(data, f, false, 60)
  assert.ok(news.some((n) => n.what === 'rimbalzo') && !f.over)
  assert.ok(f.vx >= PAD.on)
  let high = 0
  for (let i = 0; i < 60; i++) {
    step(data, f, false)
    high = Math.max(high, f.y)
  }
  assert.ok(high > 7, 'abbastanza in alto da riprendere una corda')
  const out = flying({ x: 53, y: 5 })
  go(data, out, false, 100)
  assert.ok(out.over)
})

test('tendoni a caso: si può sempre arrivare lontano, e le novità arrivano poco alla volta', () => {
  for (let k = 0; k < 12; k++) {
    const data = generateSwingData()
    assert.ok(JSON.stringify(data).length < 12_000)
    assert.ok(fly(data, playSwing(data, 450, { shake: 0, slip: 0 }))!.far > 200)
    const first = (kind: string) => data.hooks.find((h) => h[0] === kind)?.[1] ?? Infinity
    assert.ok(first('mobile') > FROM.mobile && first('breve') > FROM.breve && first('elastico') > FROM.elastico)
    assert.ok(data.pads[0]! < 15, 'il primo salto ha la rete')
    data.hooks.slice(1).forEach((h, i) => {
      const gap = h[1] - data.hooks[i]![1]
      assert.ok(gap > 5 && gap < 15, `distanza ${gap}`)
      assert.ok(h[2] >= 8 && h[2] <= 13)
    })
    for (const list of [data.hooks.map((h) => h[1]), data.hoops.map((h) => h[0]), data.pads])
      assert.deepEqual(
        list,
        list.toSorted((a, b) => a - b),
      )
  }
})

test('lo stesso volo viene sempre uguale, e chi è bravo arriva più lontano', () => {
  const data = generateSwingData()
  const move = playSwing(data, 400)
  assert.ok(swingMoveSchema.safeParse(move).success)
  assert.deepEqual(countSwing(data, move), countSwing(data, move))
  const mean = (shake: number, slip: number) => {
    const scores = Array.from({ length: 16 }, () => {
      const tent = generateSwingData()
      return countSwing(tent, playSwing(tent, 1_500, { shake, slip }))!.score
    })
    return scores.reduce((a, b) => a + b, 0) / scores.length
  }
  assert.ok(mean(1, 0) > mean(10, 0.18) * 1.5)
  assert.equal(swingAccuracy(0), 0)
  assert.equal(swingAccuracy(50_000), 100)
  assert.ok(swingAccuracy(200) < swingAccuracy(600))
})

test('i comandi impossibili si rifiutano, e il tempo lo conta il server', () => {
  const data = generateSwingData()
  for (const turns of [[-1], [0.5], ['0'], [99_999], Array(MAX_TURNS + 1).fill(1)])
    assert.equal(swingMoveSchema.safeParse({ turns }).success, false)
  assert.equal(countSwing(data, { turns: [5] }), null, 'il tempo parte dal primo tocco')
  assert.equal(countSwing(data, { turns: [0, 0] }), null, 'giù e su nello stesso scatto')
  assert.equal(countSwing(data, { turns: [0, 1, 20_000] }), null, 'un tocco dopo la caduta')
  assert.equal(countSwing(data, { turns: [] })!.score, 0)
  const move = playSwing(data, 200)
  const end = fly(data, move)!
  assert.ok(acceptableSwing(data, move, end.tick * TICK_MS))
  assert.equal(acceptableSwing(data, move, end.tick * TICK_MS * 0.5), false, 'mandato troppo presto')
  assert.equal(countSwing(data, { turns: [0, FLIGHT_TICKS] }), null, 'un tocco a tempo scaduto')
})

test('dopo un minuto il volo finisce, e le capriole in aria valgono lo stesso', () => {
  const data = generateSwingData()
  const still = fly(data, { turns: [0] })!
  assert.deepEqual([still.over, still.tick, still.news.at(-1)?.what], [true, FLIGHT_TICKS, 'tempo'])
  assert.ok(still.y > BODY && still.far < 12, 'appesi a dondolare non si fa strada')
  assert.ok(FLIGHT_TICKS * TICK_MS < SWING_LIMIT_MS - 30_000, 'resta tempo per guardare prima di partire')
  assert.ok((TOP_SPEED * FLIGHT_TICKS * TICK_MS) / 1_000 < LENGTH, 'il tendone non finisce mai')
  const last = flying({ x: 30, y: 9, spin: 1.9, tick: FLIGHT_TICKS - 1 })
  go(data, last, false, 1)
  assert.ok(last.over && last.flips === 2)
})

test('in gara: un turno solo, e il volo lo rifà il server', async () => {
  const s = await setup({ games: [swingGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<SwingData>
  assert.deepEqual([challenge.game.id, challenge.data], ['volo', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as SwingData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<SwingData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, SWING_LIMIT_MS])
  const move = playSwing(data, 150)
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'cento metri in un istante')
  s.clock.advance(Math.ceil(fly(data, move)!.tick * TICK_MS) + 1_500)
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<SwingData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ turns: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<SwingData>
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.score]),
    [
      ['vale', countSwing(data, move)!.score],
      ['luca', 0],
    ],
  )
})
