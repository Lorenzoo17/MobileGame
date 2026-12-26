import assert from 'node:assert/strict'
import { test } from 'node:test'
import { magnetsGame } from '../server/games/magnets.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableMagnets,
  BALL,
  centresOf,
  countMagnets,
  FEEL,
  generateMagnetsData,
  HEARTS,
  hoopPoints,
  MAGNETS_LIMIT_MS,
  magnetsAccuracy,
  magnetsMoveSchema,
  MAX_TURNS,
  pathAt,
  playMagnets,
  pointsOf,
  ringsOf,
  roll,
  SIZE,
  startOf,
  step,
  TICK_MS,
  WIDTH,
  type Ball,
  type MagnetsData,
  type Pull,
} from '../shared/magnets.ts'
import { setup } from './setup.ts'

/** Una macchina vuota, più quello che serve alla prova. */
const empty = (more: Partial<MagnetsData> = {}): MagnetsData => ({
  hoops: [[WIDTH / 2, 500, 2]],
  things: [],
  speed: { from: 5, to: 5, half: 1 },
  feel: FEEL,
  ...more,
})
const after = (data: MagnetsData, ticks: number, pull: Pull, from: Ball = startOf()) => {
  let b = from
  for (let i = 0; i < ticks; i++) b = step(data, b, pull)
  return b
}

test('i magneti tirano dalla loro parte, più forte da vicino; insieme si annullano', () => {
  const data = empty()
  assert.ok(after(data, 20, 1).x < WIDTH / 2 && after(data, 20, 2).x > WIDTH / 2)
  assert.equal(after(data, 60, 3).x, WIDTH / 2)
  assert.equal(after(data, 60, 0).x, WIDTH / 2)
  const gain = (x: number) => -step(data, { ...startOf(), x }, 1).vx
  assert.ok(gain(1) > gain(4) * 1.5 && gain(4) > gain(8) * 1.5)
  const glide = after(data, 15, 1)
  assert.ok(after(data, 10, 0, glide).x < glide.x - 0.1, 'lasciando va avanti per inerzia')
  let b = startOf()
  for (let i = 0; i < 900; i++) {
    b = step(data, b, i % 200 < 100 ? 1 : 2)
    assert.ok(b.x >= BALL && b.x <= WIDTH - BALL, 'le sponde la tengono dentro')
  }
})

test('la pallina è svelta: tre metri in meno di mezzo secondo, e cambia lato di colpo', () => {
  const data = empty()
  const running = after(data, 28, 1)
  assert.ok(running.x < WIDTH / 2 - 3, `${running.x}`)
  assert.ok(after(data, 6, 2, { ...startOf(), vx: -8 }).vx > 0, 'si gira in un decimo di secondo')
  // Le sfide nate prima che il movimento stesse nei dati restano com’erano.
  const { feel: _, ...old } = data
  assert.ok(after(old, 28, 1).x > running.x + 1.5)
})

test('gli anelli: al centro il massimo, di lato la metà, fuori si perde un cuore', () => {
  const through = (x: number) =>
    after(
      empty({
        hoops: [
          [4, 3, 1],
          [4, 500, 1],
        ],
      }),
      70,
      0,
      { ...startOf(), x },
    )
  const [middle, side, out] = [through(4), through(4.9), through(5.2)]
  assert.deepEqual([middle.passed, middle.hearts, pointsOf(middle), centresOf(middle)], [[1], HEARTS, 100, 1])
  assert.deepEqual([pointsOf(side), side.hearts, ringsOf(side), centresOf(side)], [55, HEARTS, 1, 0])
  assert.deepEqual([out.passed, out.hearts, pointsOf(out), ringsOf(out)], [[-1], HEARTS - 1, 0, 0])
  assert.deepEqual([1, 0.5, 0, -1].map(hoopPoints), [100, 75, 50, 0])
})

test('funghi, magneti blu e ricci', () => {
  const x = WIDTH / 2 - 0.3
  const meet = (kind: 'fungo' | 'riccio' | 'blu') => {
    const data = empty({ things: [[kind, WIDTH / 2, 4]] })
    let b: Ball = { ...startOf(), x }
    let least = Infinity
    for (let i = 0; i < 100; i++) {
      b = step(data, b, 0)
      least = Math.min(least, Math.hypot(b.x - WIDTH / 2, b.y - 4))
    }
    return { b, least }
  }
  for (const kind of ['fungo', 'riccio', 'blu'] as const) {
    const { b, least } = meet(kind)
    assert.ok(b.x < x - 0.3, `${kind}: devia la pallina`)
    assert.ok(least >= SIZE[kind] + BALL - 1e-9, `${kind}: non si attraversa`)
    assert.equal(b.hearts, kind === 'riccio' ? HEARTS - 1 : HEARTS, `${kind}: i cuori`)
  }
})

test('macchine a caso: la strada buona è libera e si può andare lontano', () => {
  for (let i = 0; i < 8; i++) {
    const data = generateMagnetsData()
    for (const [n, [x, y, half]] of data.hoops.entries()) {
      assert.ok(x - half > 0 && x + half < WIDTH)
      assert.ok(n === 0 || y > data.hoops[n - 1]![1] + 5, 'un anello alla volta')
    }
    for (const [j, [kind, x, y]] of data.things.entries()) {
      assert.ok(j === 0 || y > data.things[j - 1]![2], 'in ordine')
      const next = data.hoops.findIndex((hoop) => hoop[1] > y)
      assert.ok(Math.abs(x - pathAt(data, y, next)) > SIZE[kind] + BALL + 0.3, `${kind} sulla strada`)
    }
    const move = playMagnets(data)
    assert.ok(magnetsMoveSchema.safeParse(move).success)
    assert.ok(ringsOf(roll(data, move)) > 40, `chi segue gli anelli va lontano: ${ringsOf(roll(data, move))}`)
  }
  for (const stuck of [0, 0.5, 0.999]) assert.ok(generateMagnetsData(() => stuck).hoops.length > 100)
})

test('chi non tocca niente finisce presto, e non resta mai incastrato', () => {
  for (let i = 0; i < 150; i++) {
    const end = roll(generateMagnetsData(), { turns: [] })
    assert.ok(end.hearts === 0 && end.tick * TICK_MS < 70_000, `${(end.tick * TICK_MS) / 1000} secondi`)
  }
})

test('senza toccare niente si fanno pochi punti', () => {
  const scores = Array.from({ length: 200 }, () => countMagnets(generateMagnetsData(), { turns: [] })!.score).sort((a, b) => a - b)
  assert.ok(scores[100]! < 300, `${scores[100]}`)
})

test('più si è bravi più punti si fanno; la precisione segue la curva', () => {
  const middle = (hand: Parameters<typeof playMagnets>[2]) =>
    Array.from({ length: 25 }, () => {
      const data = generateMagnetsData()
      return countMagnets(data, playMagnets(data, Infinity, hand))!.score
    }).sort((a, b) => a - b)[12]!
  const novice = middle({ every: 8, late: 10, shake: 1.6 })
  const expert = middle({ every: 3, late: 3, shake: 0.45 })
  assert.ok(novice > 200 && expert > novice * 3, `${novice} ${expert}`)
  assert.deepEqual([0, 400, 1_100, 4_500, 10_999, 11_000, 20_000].map(magnetsAccuracy), [0, 20, 50, 80, 99, 100, 100])
})

test('i tocchi impossibili no, e una partita lunga sta in un invio', () => {
  const data = generateMagnetsData()
  const move = playMagnets(data, 12)
  const end = roll(data, move)
  assert.deepEqual(countMagnets(data, move), { score: pointsOf(end), tiebreak: centresOf(end) })
  assert.equal(acceptableMagnets(data, move, end.tick * TICK_MS), true)
  assert.equal(acceptableMagnets(data, move, end.tick * TICK_MS - 2_000), false, 'non può essere già lì')
  assert.ok(countMagnets(data, { turns: [1, 40 * 4 + 3, 4 + 2, 9 * 4] }))
  assert.equal(countMagnets(data, { turns: [0] }), null, 'un cambio che non cambia niente')
  assert.equal(countMagnets(data, { turns: [41, 2] }), null, 'due cambi nello stesso scatto')
  for (const turns of [[-1], [1.5], Array.from({ length: MAX_TURNS + 1 }, () => 9)])
    assert.equal(magnetsMoveSchema.safeParse({ turns }).success, false)
  // Più cambi possibile in tutto il tempo che c'è: il peggio che può partire da un telefono.
  const ticks = Math.ceil(MAGNETS_LIMIT_MS / TICK_MS)
  const slow = Math.floor((ticks - MAX_TURNS * 3) / 247)
  const longest = Array.from({ length: MAX_TURNS }, (_, i) => (i < slow ? 1_000 : 25))
  assert.ok(JSON.stringify({ move: { turns: longest } }).length < 10_000)
  const steady = Array.from({ length: MAX_TURNS }, () => Math.floor(ticks / MAX_TURNS) * 4 + 1)
  assert.ok(JSON.stringify({ move: { turns: steady } }).length < 10_000)
})

test('in gara: un turno solo, e la discesa la rifà il server', async () => {
  const s = await setup({ games: [magnetsGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<MagnetsData>
  assert.deepEqual([challenge.game.id, challenge.data], ['magneti', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as MagnetsData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<MagnetsData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, MAGNETS_LIMIT_MS])
  const move = playMagnets(data, 15)
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'quindici anelli in un istante')
  s.clock.advance(Math.ceil(roll(data, move).tick * TICK_MS) + 1_500)
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<MagnetsData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ turns: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<MagnetsData>
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.score]),
    [
      ['vale', countMagnets(data, move)!.score],
      ['luca', countMagnets(data, { turns: [] })!.score],
    ],
  )
})
