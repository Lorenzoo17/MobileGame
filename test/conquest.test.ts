import assert from 'node:assert/strict'
import { test } from 'node:test'
import { conquestGame } from '../server/games/conquest.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableConquest,
  begin,
  CELL,
  COLS,
  CONQUEST_LIMIT_MS,
  conquestAccuracy,
  conquestMoveSchema,
  countConquest,
  floorOf,
  FREE,
  generateConquestData,
  GOAL,
  HEARTS,
  LAND,
  landPoints,
  LONG,
  MAX_LETTERS,
  playConquest,
  POINTS,
  replay,
  REST,
  SHAPE_COUNT,
  step,
  TICK_MS,
  TRAIL,
  WAYS,
  WIDE,
  written,
  type Arena,
  type ConquestData,
  type Happening,
  type World,
} from '../shared/conquest.ts'
import { setup } from './setup.ts'

const [RIGHT, DOWN, LEFT, UP] = [0, WAYS / 4, WAYS / 2, (WAYS * 3) / 4]
/** Una pista senza buchi con quello che serve; si parte in mezzo. */
const arena = (more: Partial<Arena> = {}): Arena => ({
  shape: 0,
  start: [WIDE / 2, LONG / 2],
  foes: [['pallina', 1.5, 1.5, 3]],
  coins: [],
  stars: [],
  pace: 1,
  ...more,
})
const dataOf = (...arenas: Arena[]): ConquestData => ({ arenas })
/** Va da quella parte per tanti scatti; dà tutto quello che è successo. */
function go(data: ConquestData, w: World, command: number, ticks: number) {
  const news: Happening[] = []
  for (let i = 0; i < ticks; i++) {
    step(data, w, i ? null : command)
    news.push(...w.news)
  }
  return news
}
const loop = (data: ConquestData, w: World) => [UP, RIGHT, DOWN, LEFT].flatMap((way) => go(data, w, way, way === DOWN ? 48 : 36))

test('si va dove si vuole; senza dito ci si ferma a casa, ma mai fuori', () => {
  const data = dataOf(arena())
  const w = begin(data)
  go(data, w, RIGHT, 10)
  assert.ok(w.x > WIDE / 2 + 0.8 && w.y === LONG / 2 && w.home)
  const { x } = w
  go(data, w, REST, 20)
  assert.equal(w.x, x, 'a casa si sta fermi')
  go(data, w, RIGHT, 20)
  assert.equal(w.home, false)
  const out = w.x
  go(data, w, REST, 5)
  assert.ok(w.x > out, 'fuori si va avanti')
  go(data, w, LEFT, 12)
  go(data, w, REST, 60)
  assert.ok(w.home && !w.moving, 'e appena si torna ci si ferma')
  // Contro il bordo non si cade.
  go(data, w, LEFT, 300)
  assert.ok(w.x > 0 && w.x < 0.6)
})

test('chi chiude un giro prende tutto quello che c’è dentro', () => {
  const [x, y] = [WIDE / 2, LONG / 2]
  const data = dataOf(arena({ coins: [[x + 1.6, y - 2.4]], stars: [[x + 1.2, y - 2.2, 2]] }))
  const w = begin(data)
  const { owned } = w
  const news = loop(data, w)
  const won = news.find((n) => n.what === 'presa')!
  assert.ok(news.some((n) => n.what === 'fuori') && won, 'uscito e tornato')
  assert.equal(won.coins, 1)
  assert.equal(won.times, 2)
  assert.equal(won.points, (landPoints(won.share) + POINTS.coin) * 2)
  assert.equal(w.points, won.points)
  assert.equal(w.owned, w.cells.filter((c) => c === LAND).length)
  assert.ok(w.owned > owned + 60, 'molto più della sola scia')
  assert.ok(!w.cells.includes(TRAIL))
  assert.ok(landPoints(0.2) > 2 * landPoints(0.1), 'un giro grande vale più di due piccoli')
})

test('un nemico sulla scia la spezza: si torna a casa con un cuore in meno', () => {
  const [x, y] = [WIDE / 2, LONG / 2]
  // Una pallina che passa proprio di lì.
  const data = dataOf(arena({ foes: [['pallina', x - 4, y - 3, 0]] }))
  const w = begin(data)
  const news = go(data, w, UP, 60)
  assert.ok(news.some((n) => n.what === 'taglio'))
  assert.equal(w.hearts, HEARTS - 1)
  assert.ok(w.home || w.moving === false)
  assert.ok(!w.cells.includes(TRAIL) && w.points === 0)
  // A casa non può succedere niente.
  const safe = begin(data)
  go(data, safe, REST, 3_000)
  assert.equal(safe.hearts, HEARTS)
})

test('l’ape va sulla scia, l’autoscontro prende la mira prima di caricare', () => {
  const [x, y] = [WIDE / 2, LONG / 2]
  const hive = dataOf(arena({ foes: [['ape', x + 4, y - 4, 24]] }))
  const w = begin(hive)
  go(hive, w, UP, 40)
  go(hive, w, LEFT, 20)
  const before = w.foes[0]!.x
  go(hive, w, UP, 40)
  assert.ok(w.foes[0]!.x < before - 0.8, 'si avvicina alla scia')

  const track = dataOf(arena({ foes: [['auto', x, 2, 0]] }))
  const v = begin(track)
  let aimed = 0
  let charged = 0
  for (let i = 0; i < 400 && !charged; i++) {
    // Avanti e indietro di lato: fuori, ma lontano.
    step(track, v, i === 0 ? RIGHT : null)
    if (v.foes[0]!.mode === 1) aimed ||= v.tick
    if (v.foes[0]!.mode === 2) charged = v.tick
  }
  assert.ok(aimed && charged - aimed >= 40, `avvisa per due terzi di secondo: ${charged - aimed}`)
})

test('i nemici chiusi dentro valgono punti, e con abbastanza pista si passa all’arena dopo', () => {
  const [x, y] = [WIDE / 2, LONG / 2]
  // Un autoscontro sta fermo finché non prende la mira: il giro gli si chiude attorno.
  const data = dataOf(arena({ foes: [['auto', x + 1.6, y - 2.4, 0]] }), arena({ shape: 1 }))
  const w = begin(data)
  const news = loop(data, w)
  const won = news.find((n) => n.what === 'presa')!
  assert.equal(won.cages, 1)
  assert.ok(
    news.some((n) => n.what === 'arena' && n.swept),
    'niente più nemici: arena finita',
  )
  assert.equal(w.points, landPoints(won.share) + POINTS.cage + POINTS.arena)
  go(data, w, REST, 150)
  assert.equal(w.arena, 1)
  assert.ok(w.home && w.hearts === HEARTS && w.owned < 200)
  assert.ok(GOAL > 0.5 && GOAL < 0.8)
})

test('arene a caso: tutto sta sulla pista, lontano da chi comincia', () => {
  for (let k = 0; k < 12; k++) {
    const data = generateConquestData()
    assert.ok(JSON.stringify(data).length < 12_000)
    data.arenas.forEach(({ shape, start, foes, coins, stars, pace }, n) => {
      assert.ok(shape >= 0 && shape < SHAPE_COUNT && pace >= 1 && pace <= 1.8)
      const floor = floorOf(shape)
      const spots = [start, ...coins, ...stars, ...foes.map(([, x, y]) => [x, y])]
      for (const [x, y] of spots) assert.equal(floor[Math.floor(y! / CELL) * COLS + Math.floor(x! / CELL)], FREE, `arena ${n}`)
      for (const [, x, y] of foes) assert.ok(Math.hypot(x - start[0], y - start[1]) > 1.9, 'nessun nemico addosso')
    })
    assert.ok(data.arenas[0]!.foes.length < data.arenas[8]!.foes.length)
  }
  // Ogni forma è un pezzo solo: si arriva dappertutto.
  for (let shape = 0; shape < SHAPE_COUNT; shape++) {
    const floor = floorOf(shape).slice()
    const todo = [floor.indexOf(FREE)]
    while (todo.length) {
      const i = todo.pop()!
      if (floor[i] !== FREE) continue
      floor[i] = LAND
      if (i % COLS) todo.push(i - 1)
      if ((i + 1) % COLS) todo.push(i + 1)
      todo.push(i - COLS, i + COLS)
    }
    assert.ok(!floor.includes(FREE), `forma ${shape}`)
  }
})

test('la stessa partita viene sempre uguale, e chi è bravo arriva più lontano', () => {
  const data = generateConquestData()
  const move = playConquest(data, 2_000)
  assert.ok(conquestMoveSchema.safeParse(move).success)
  assert.deepEqual(countConquest(data, move), countConquest(data, move))
  const mean = (hand: Parameters<typeof playConquest>[2]) => {
    const scores = Array.from({ length: 9 }, () => {
      const course = generateConquestData()
      return countConquest(course, playConquest(course, 5_000, hand))!.score
    })
    return scores.reduce((a, b) => a + b, 0) / scores.length
  }
  assert.ok(mean({ slip: 0.04, reach: 6, think: 12 }) > mean({ slip: 0.7, reach: 3, think: 40 }))
  assert.equal(conquestAccuracy(0), 0)
  assert.equal(conquestAccuracy(50_000), 100)
  assert.ok(conquestAccuracy(1_000) < conquestAccuracy(3_000))
})

test('i comandi impossibili si rifiutano, e il tempo lo conta il server', () => {
  const data = generateConquestData()
  for (const turns of ['A', 'A!', 'è0', 'A'.repeat(MAX_LETTERS + 2)]) assert.equal(conquestMoveSchema.safeParse({ turns }).success, false)
  assert.equal(countConquest(data, { turns: 'A2' }), null, 'un comando che non esiste')
  assert.equal(countConquest(data, { turns: 'BCAD' }), null, 'due comandi nello stesso scatto')
  assert.equal(countConquest(data, { turns: '' })!.score, 0)
  // Un'attesa lunga si scrive a pezzi, e torna uguale.
  const late = replay(data, { turns: written(written('', 200, RIGHT), 6, REST) })!
  assert.ok(late.tick > 200 && late.tick < 260 && late.home)
  const move = playConquest(data, 1_200)
  const end = replay(data, move)!
  assert.ok(acceptableConquest(data, move, end.tick * TICK_MS))
  assert.equal(acceptableConquest(data, move, end.tick * TICK_MS * 0.5), false, 'mandata troppo presto')
  // La partita più lunga possibile sta nel tempo del server e nella richiesta più grande.
  assert.ok(replay(data, { turns: written('', 0, RIGHT) })!.tick * TICK_MS < CONQUEST_LIMIT_MS - 5_000)
  assert.ok(MAX_LETTERS + 200 < 10_000)
})

test('in gara: un turno solo, e la partita la rifà il server', async () => {
  const s = await setup({ games: [conquestGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<ConquestData>
  assert.deepEqual([challenge.game.id, challenge.data], ['conquista', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as ConquestData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<ConquestData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, CONQUEST_LIMIT_MS])
  const move = playConquest(data, 600)
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'mezza arena in un istante')
  s.clock.advance(Math.ceil(replay(data, move)!.tick * TICK_MS) + 1_500)
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<ConquestData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ turns: '' }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<ConquestData>
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.score]),
    [
      ['vale', countConquest(data, move)!.score],
      ['luca', 0],
    ],
  )
})
