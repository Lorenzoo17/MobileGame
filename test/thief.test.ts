import assert from 'node:assert/strict'
import { test } from 'node:test'
import { thiefGame } from '../server/games/thief.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableThief,
  ALARM,
  blockedOf,
  cleanSweep,
  countCandies,
  dash,
  filmOf,
  findPath,
  generateLevel,
  generateThiefData,
  guardAt,
  LEVELS,
  opening,
  placeOf,
  planOf,
  playThief,
  PRIZES,
  replay,
  REST,
  ROWS,
  sees,
  SPOTS,
  spotAt,
  START,
  step,
  tap,
  THIEF_LIMIT_MS,
  thiefAccuracy,
  thiefMoveSchema,
  TICK_MS,
  type Tap,
  type ThiefData,
  type ThiefLevel,
  type World,
} from '../shared/thief.ts'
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
const DAYS = Array.from({ length: 8 }, (_, i) => generateThiefData(seeded(i)))

/** Da destra-sinistra e basso-alto alla casella. */
const at = (u: number, v: number) => spotAt((v + u) / 2, (v - u) / 2)
/** Una fiera semplice: due caramelle in fila, l'uscita, e un guardiano che guarda in basso da lontano. */
const plain: ThiefLevel = {
  start: at(0, 0),
  exit: at(0, 8),
  walls: [],
  candies: [
    { spot: at(0, 4), coins: 10 },
    { spot: at(4, 8), coins: 20 },
  ],
  guards: [{ path: [at(-4, 14)], pace: 16, phase: 0, looks: [40] }],
  range: 3,
  wide: 0.87,
  limit: 400,
}
const simple: ThiefData = { levels: [plain, plain] }
const until = (data: ThiefData, world: World, ticks: number) => {
  for (let i = 0; i < ticks; i++) world = step(data, world)
  return world
}
const ready = (data: ThiefData) => until(data, opening(data), START)

test('la mappa: rombi vicini, con otto passi, e la strada più corta gira intorno alle casse', () => {
  assert.equal(SPOTS.length, 72)
  SPOTS.forEach(({ x, y, u, v }, i) => assert.deepEqual([spotAt(x, y), x - y, x + y], [i, u, v]))
  const empty = blockedOf(plain)
  assert.deepEqual(findPath(empty, at(0, 0), at(0, 4)), [at(0, 2), at(0, 4)])
  const wall = blockedOf({ ...plain, walls: [[at(0, 2), 0]] })
  assert.equal(findPath(wall, at(0, 0), at(0, 2)), null)
  assert.equal(findPath(wall, at(0, 0), at(0, 4))!.length, 4, 'non si tagliano gli spigoli')
})

test('ogni livello si può ripulire tutto senza farsi mai vedere, ma non correndo a caso', () => {
  for (const { levels } of DAYS) {
    assert.equal(levels.length, LEVELS)
    for (const [n, level] of levels.entries()) {
      const plan = planOf(n)
      // Ogni tanto, con tanti guardiani, esce una fiera un pochino più facile.
      const easier = planOf(Math.max(0, n - 5))
      assert.ok([plan.guards, easier.guards].includes(level.guards.length) && level.limit === plan.limit)
      assert.ok([plan.candies, easier.candies].includes(level.candies.length))
      assert.deepEqual(level.candies.map((one) => one.coins), PRIZES.slice(0, level.candies.length)) // prettier-ignore
      assert.ok(SPOTS[level.start]!.v === 0 && SPOTS[level.exit]!.v === ROWS - 1)
      const busy = [level.start, level.exit, ...level.walls.map(([spot]) => spot), ...level.candies.map((one) => one.spot)]
      assert.equal(new Set(busy).size, busy.length, 'ognuno ha la sua casella')
      for (const { path } of level.guards) assert.ok(path.every((spot) => !blockedOf(level)[spot]))
      assert.ok(n < 1 || !dash(level), `livello ${n + 1}: di corsa ti prendono`)
      // La strada sicura si gioca davvero, tocco per tocco: nessuno si accorge di niente.
      const legs = cleanSweep(level)
      assert.ok(legs, `livello ${n + 1}`)
      const data = { levels: [level] }
      let world = ready(data)
      for (const [beat, to] of legs) {
        while (world.tick < START + beat * 2 && !world.over) {
          world = step(data, world)
          assert.ok(Math.max(...world.alarm) < ALARM / 2, `livello ${n + 1}: quasi visto`)
        }
        world = tap(data, world, to) ?? world
      }
      world = until(data, world, 20)
      assert.equal(world.over?.why, 'finito', `livello ${n + 1}`)
      assert.equal(world.saved[0]!.bag.length, level.candies.length)
    }
  }
})

test('anche quando il caso non aiuta esce un livello che si può vincere', () => {
  for (const n of [0, 12, 24]) assert.ok(cleanSweep(generateLevel(n, () => 0.5)))
})

test('il ladro va dove si tocca, prende le caramelle e scappa solo con qualcosa nel sacco', () => {
  let world = tap(simple, ready(simple), at(0, 2))!
  assert.deepEqual([world.me.to, world.path], [at(0, 2), []])
  world = until(simple, world, 4)
  assert.deepEqual(placeOf(world.me), { x: 0.5, y: 0.5 }, 'a metà del passo')
  // A metà strada si può tornare indietro senza finire il passo.
  const back = until(simple, tap(simple, world, at(0, 0))!, 4)
  assert.deepEqual([back.me.from, back.me.long], [at(0, 0), 0])
  // Con il sacco vuoto l'uscita non fa niente; passandoci sopra senza fermarsi, neanche.
  const empty = until(simple, tap(simple, ready(simple), at(0, 6))!, 60)
  assert.deepEqual([empty.bag, empty.level], [[0], 0], 'la caramella era sulla strada')
  const one = until(simple, tap(simple, ready(simple), at(0, 4))!, 16)
  assert.deepEqual(one.bag, [0])
  const out = until(simple, tap(simple, one, at(0, 8))!, 16)
  assert.deepEqual([out.level, out.bag, out.since], [1, [], out.tick + REST])
  // 10 di caramella, 20 di livello, 28 per il tempo: 32 scatti su 400.
  assert.deepEqual(out.saved, [{ level: 0, bag: [0], ticks: 32, coins: 58 }])
  assert.equal(tap(simple, out, at(0, 4)), null, 'fra un livello e l’altro si aspetta')
  const lonely: ThiefData = { levels: [{ ...plain, candies: [plain.candies[1]!] }, plain] }
  const nothing = until(lonely, tap(lonely, ready(lonely), at(0, 8))!, 40)
  assert.deepEqual([nothing.level, nothing.over, nothing.me.from], [0, null, at(0, 8)])
})

test('un guardiano vede solo nella luce, e le casse la fermano', () => {
  const guard = { path: [at(0, 10)], pace: 16, phase: 0, looks: [40] }
  const level: ThiefLevel = { ...plain, guards: [guard] }
  const pose = guardAt(guard, 0)
  const spot = (u: number, v: number) => [SPOTS[at(u, v)]!.x, SPOTS[at(u, v)]!.y] as const
  assert.ok(sees(level, pose, ...spot(0, 6)))
  assert.ok(!sees(level, pose, ...spot(0, 12)), 'alle spalle')
  assert.ok(!sees(level, pose, ...spot(4, 10)), 'di lato')
  assert.ok(!sees(level, pose, ...spot(0, 2)), 'lontano')
  assert.ok(!sees({ ...level, walls: [[at(0, 8), 0]] }, pose, ...spot(0, 6)), 'dietro una cassa')
  // Di ronda si va avanti e indietro senza salti, e il giro ricomincia da capo.
  const film = filmOf({ path: [at(0, 4), at(1, 5), at(1, 7)], pace: 10, phase: 0 })
  film.forEach((now, i) => {
    const next = film[(i + 1) % film.length]!
    assert.ok(Math.hypot(next.x - now.x, next.y - now.y) < 0.15)
    const spin = Math.abs(next.turn - now.turn)
    assert.ok(Math.min(spin, 64 - spin) <= 2)
  })
})

test('ci si può affacciare un attimo; chi resta nella luce è preso e perde il sacco', () => {
  const level: ThiefLevel = { ...plain, guards: [{ path: [at(0, 8)], pace: 16, phase: 0, looks: [40] }], exit: at(1, 15) }
  const data: ThiefData = { levels: [level] }
  let world = tap(data, ready(data), at(0, 4))!
  while (!world.alarm[0]) world = step(data, world)
  world = until(data, world, 3)
  assert.ok(world.alarm[0]! > 0 && !world.over)
  const away = until(data, tap(data, world, at(0, 0))!, 30)
  assert.deepEqual([away.over, away.alarm], [null, [0]], 'si è dimenticato')
  const caught = until(data, world, 10)
  assert.deepEqual([caught.over, caught.coins], [{ why: 'preso', guard: 0 }, 0])
  assert.deepEqual(until(simple, ready(simple), 400).over, { why: 'tempo' })
})

test('sempre più difficile, poco alla volta, e chi è più bravo va più avanti', () => {
  for (let n = 1; n < LEVELS; n++) {
    const [a, b] = [planOf(n - 1), planOf(n)]
    assert.ok(b.limit < a.limit && b.limit > a.limit * 0.96)
    assert.ok(b.guards >= a.guards && b.guards <= a.guards + 1 && b.candies >= a.candies && b.candies <= a.candies + 1)
    assert.ok(b.pace <= a.pace && b.pace >= a.pace - 1 && b.range >= a.range && b.half >= a.half)
  }
  const scores = [
    { slip: 0.7, late: 24, greed: 0.5 },
    { slip: 0.2, late: 12, greed: 0.75 },
    { slip: 0.03, late: 6, greed: 0.97 },
  ].map((skill, i) => {
    const random = seeded(40 + i)
    return DAYS.flatMap((data) => [0, 1, 2, 3].map(() => replay(data, playThief(data, { ...skill, random }))!.coins))
  })
  const means = scores.map((list) => list.reduce((a, b) => a + b, 0) / list.length)
  assert.deepEqual([...means].sort((a, b) => a - b), means) // prettier-ignore
  assert.deepEqual([thiefAccuracy(0), thiefAccuracy(2_000)], [0, 100])
})

test('contano i gettoni, poi il tempo; i tocchi impossibili non passano', () => {
  const score = (...taps: Tap[]) => countCandies(simple, { taps })
  assert.deepEqual(score(), { score: 0, tiebreak: 0 })
  const [quick, slow] = [score([START, at(0, 4)], [16, at(0, 8)])!, score([START + 1, at(0, 4)], [16, at(0, 8)])!]
  assert.ok(quick.score >= 55 && quick.tiebreak > slow.tiebreak)
  assert.equal(score([START - 1, at(0, 4)]), null, 'prima della partenza')
  assert.equal(score([START + 401, at(0, 4)]), null, 'a tempo finito')
  assert.equal(countCandies({ levels: [{ ...plain, walls: [[at(0, 2), 0]] }] }, { taps: [[START, at(0, 2)]] }), null, 'dentro una cassa')
  for (const one of [[0], [0.5, 0], [-1, 0], [0, 72], [THIEF_LIMIT_MS / TICK_MS + 1, 0]])
    assert.equal(thiefMoveSchema.safeParse({ taps: [one] }).success, false)
  const move = { taps: [[START + 60, at(0, 4)]] as Tap[] }
  assert.ok(acceptableThief(simple, move, 4_000) && !acceptableThief(simple, move, 2_400))
  // Anche la partita più lunga ci sta nel tempo del turno.
  const longest = START + Array.from({ length: LEVELS }, (_, n) => planOf(n).limit + REST).reduce((a, b) => a + b, 0)
  assert.ok(longest * TICK_MS <= THIEF_LIMIT_MS)
})

test('in gara: un turno solo, e i gettoni li conta il server', async () => {
  // Una partita sempre uguale: in una a caso, ogni tanto chi gioca per finta si fa prendere subito.
  const s = await setup({ games: [{ ...thiefGame, generate: () => DAYS[0]! }] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<ThiefData>
  assert.deepEqual([challenge.game.id, challenge.data], ['ladro', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as ThiefData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<ThiefData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, THIEF_LIMIT_MS])
  const move = playThief(data, { slip: 0, greed: 1, random: seeded(3) })
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'una partita intera in un istante')
  s.clock.advance(move.taps.reduce((sum, [wait]) => sum + wait, 0) * TICK_MS)
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<ThiefData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ taps: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<ThiefData>
  const scores = Object.fromEntries(seen.entries.map((e) => [e.player.name, e.score]))
  assert.deepEqual(scores, { vale: countCandies(data, move)!.score, luca: 0 })
  assert.ok(scores.vale! > 80)
})
