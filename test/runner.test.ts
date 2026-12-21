import assert from 'node:assert/strict'
import { test } from 'node:test'
import { runnerGame } from '../server/games/runner.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableRunner,
  CALM,
  countRunner,
  generateRunnerData,
  LENGTH,
  MAX_PRESSES,
  PACE,
  playRunner,
  race,
  RUNNER_LIMIT_MS,
  runnerAccuracy,
  runnerMoveSchema,
  speedAt,
  START,
  step,
  TICK_MS,
  type Runner,
  type RunnerData,
} from '../shared/runner.ts'
import { setup } from './setup.ts'

/** Un prato senza niente, più quello che serve alla prova. */
const field = (more: Partial<RunnerData> = {}): RunnerData => ({ pits: [], ledges: [], things: [], pace: PACE, ...more })

/** Il punto più alto di un salto, premendo subito e tenendo per hold scatti. */
const peak = (hold: number) => {
  let r: Runner = START
  let top = 0
  for (let t = 0; t < 120; t++) {
    r = step(field(), r, t === 0, t === hold)
    top = Math.max(top, r.y)
  }
  return { top, back: r.on === -1 }
}

test('si corre da soli, sempre più veloci; si salta, e tenendo premuto si va più su', () => {
  assert.ok(speedAt({ pace: PACE }, 300) > speedAt({ pace: PACE }, 0) * 1.5)
  const tap = peak(1)
  const hold = peak(60)
  assert.ok(tap.back && hold.back, 'si torna sul prato')
  assert.ok(tap.top > 1.3 && hold.top > tap.top + 0.8, `${tap.top} ${hold.top}`)
  // Un tocco appena prima di atterrare vale lo stesso.
  let r: Runner = step(field(), START, true, false)
  r = step(field(), r, false, true)
  while (r.vy > 0 || r.y > 0.2) r = step(field(), r)
  r = step(field(), r, true, false)
  for (let i = 0; i < 12; i++) r = step(field(), r)
  assert.ok(r.y > 0.3, 'il salto parte all’atterraggio')
})

test('si sbatte contro animali, staccionate, casse e spine; sotto gli uccelli si passa', () => {
  const still = (data: RunnerData) => race(data, { presses: [] })
  for (const kind of ['riccio', 'staccionata', 'mucca'] as const) {
    const { hit, trace } = still(field({ things: [{ kind, x: 30, y: 0 }] }))
    assert.equal(hit, kind)
    assert.ok(trace.at(-1)!.x > 28 && trace.at(-1)!.x < 30)
  }
  assert.equal(still(field({ things: [{ kind: 'uccello', x: 30, y: 1.22 }] })).trace.at(-1)!.x >= LENGTH, true, 'sotto si passa')
  assert.equal(still(field({ things: [{ kind: 'uccello', x: 30, y: 0.4 }] })).hit, 'uccello')
  assert.equal(still(field({ pits: [[30, 32]] })).hit, 'spine')
  assert.equal(still(field({ pits: [[30, 30.4]] })).hit, null, 'una buca stretta si passa di corsa')
  assert.equal(still(field({ ledges: [{ kind: 'cassa', from: 30, to: 32, y: 0.9 }] })).hit, 'cassa')
  assert.equal(still(field({ ledges: [{ kind: 'piattaforma', from: 30, to: 32, y: 1.4 }] })).hit, null, 'sotto le assi si passa')
})

test('si sale sulle assi e sulle casse, e da lì si scende', () => {
  const data = field({
    ledges: [
      { kind: 'cassa', from: 30, to: 33, y: 0.9 },
      { kind: 'piattaforma', from: 34, to: 40, y: 1.8 },
    ],
    pits: [[33, 41]],
  })
  const move = playRunner(data, 60)
  const { trace, hit } = race(data, move)
  assert.equal(hit, null)
  assert.ok(
    trace.some((r) => r.on === 1),
    'è passato sull’asse',
  )
  assert.ok(
    trace.some((r) => r.x > 41 && r.on === -1),
    'ed è tornato sul prato',
  )
})

test('corse a caso: gli uccelli dopo un po’, e si possono fare fino in fondo', () => {
  for (let i = 0; i < 6; i++) {
    const data = generateRunnerData()
    const move = playRunner(data)
    assert.deepEqual(countRunner(data, move), { score: LENGTH, tiebreak: 0 })
    assert.ok(runnerMoveSchema.safeParse(move).success && move.presses.length < MAX_PRESSES)
    assert.ok(race(data, move).trace.length * TICK_MS < RUNNER_LIMIT_MS)
    assert.ok(data.things.length + data.pits.length > 100)
    for (const { x } of data.things) assert.ok(x >= CALM, 'i primi metri sono liberi')
    for (const [a] of data.pits) assert.ok(a >= CALM)
    assert.ok(
      data.things.every((t) => t.kind !== 'uccello' || t.x > 40),
      'gli uccelli arrivano dopo',
    )
    assert.ok(countRunner(data, { presses: [] })!.score < 100, 'chi non salta mai sbatte presto')
  }
  // Sempre gli stessi numeri a caso: la generazione deve comunque finire.
  for (const stuck of [0, 0.5, 0.999]) assert.ok(generateRunnerData(() => stuck).things.length >= 0)
})

test('ogni metro è un punto, a parità contano i centimetri; i salti impossibili no', () => {
  const data = generateRunnerData()
  const move = playRunner(data, 120)
  const end = race(data, move).trace.at(-1)!
  assert.deepEqual(countRunner(data, move), { score: Math.floor(end.x), tiebreak: Math.floor((end.x % 1) * 100) })
  assert.equal(acceptableRunner(data, move, end.tick * TICK_MS), true)
  assert.equal(acceptableRunner(data, move, end.tick * TICK_MS - 2_000), false, 'non può essere già lì')
  assert.equal(countRunner(data, { presses: [30, 0] }), null, 'tenuto per zero scatti')
  assert.equal(countRunner(data, { presses: [30, 5, 0, 5] }), null, 'premuto mentre era già giù')
  assert.ok(countRunner(data, { presses: [0, 5, 1, 5, 40] }), 'l’ultimo tocco può restare giù')
  for (const presses of [[-1], [1.5], Array.from({ length: MAX_PRESSES + 1 }, () => 9)])
    assert.equal(runnerMoveSchema.safeParse({ presses }).success, false)
  const longest = JSON.stringify({ move: { presses: Array.from({ length: MAX_PRESSES }, () => 1234) } })
  assert.ok(longest.length < 10_000, 'sta in un invio')
  assert.deepEqual([0, 50, 150, 300, 499, 500, 900].map(runnerAccuracy), [0, 20, 50, 80, 99, 100, 100])
})

test('in gara: un turno solo, e la corsa la rifà il server', async () => {
  const s = await setup({ games: [runnerGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<RunnerData>
  assert.deepEqual([challenge.game.id, challenge.data], ['corsa', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as RunnerData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<RunnerData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, RUNNER_LIMIT_MS])
  const move = playRunner(data, 150)
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'centocinquanta metri in un istante')
  s.clock.advance(Math.ceil(race(data, move).trace.length * TICK_MS) + 1_300)
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<RunnerData>
  assert.equal(done.finished, true)
  // Luca non salta mai.
  await s.playRounds(luca!, group.id, [{ presses: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<RunnerData>
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.score]),
    [
      ['vale', countRunner(data, move)!.score],
      ['luca', countRunner(data, { presses: [] })!.score],
    ],
  )
})
