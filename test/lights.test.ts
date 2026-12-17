import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lightsGame } from '../server/games/lights.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import { curveAccuracy, ENDLESS_LEVELS } from '../shared/endless.ts'
import {
  countLights,
  FACES,
  generateLightsData,
  LEVELS,
  LIGHTS_LIMITS_MS,
  lightsAccuracy,
  watchMs,
  type LightsData,
  type LightsRound,
} from '../shared/lights.ts'
import { setup } from './setup.ts'

const data: LightsData = {
  sequences: [
    [0, 1, 0, 2],
    [3, 3, 4, 5, 1],
    [5, 2, 2, 0, 1, 4],
  ],
}

test('senza fine: contano le luci di fila fino al primo errore, e lì la partita finisce', () => {
  assert.deepEqual(countLights(data, { taps: data.sequences }), { score: 15, tiebreak: 0 })
  // Un errore nella seconda sequenza: valgono le 4 della prima e la luce prima dell'errore; il resto no.
  const wrongSecond = [[0, 1, 0, 2], [3, 4, 4, 5, 1], [...data.sequences[2]!]]
  assert.deepEqual(countLights(data, { taps: wrongSecond }), { score: 5, tiebreak: 0 })
  // Tempo finito a metà: valgono i tocchi giusti fatti.
  assert.deepEqual(countLights(data, { taps: [[0, 1], [], []] }), { score: 2, tiebreak: 0 })
  assert.equal(countLights(data, { taps: [[0, 1, 0, 2, 3], [], []] }), null, 'più tocchi che lampi')
  assert.equal(countLights(data, { taps: [[], []] }), null, 'manca una sequenza')
  const over = lightsGame.rounds!.over!
  assert.equal(over(data, 0, [0, 1, 0, 2]), false, 'sequenza giusta: si va avanti')
  assert.equal(over(data, 0, [0, 1]), true, 'tempo finito prima dell’ultimo lampo')
  assert.equal(over(data, 0, [0, 2]), true, 'tocco sbagliato')
  assert.equal(over(data, 0, null), true, 'nessuna mossa')
})

test('precisione: una curva a soglie, in linea retta fra una soglia e l’altra', () => {
  assert.deepEqual(
    [0, 5, 13, 21, 45, 76, 77, 200].map((l) => lightsAccuracy(l)),
    [0, 25, 42, 60, 85, 99, 100, 100],
  )
  const curve = [
    [0, 0],
    [10, 50],
    [20, 100],
  ] as const
  assert.deepEqual(
    [-3, 0, 5, 10, 19.9, 20, 25].map((s) => curveAccuracy(curve, s)),
    [0, 0, 25, 50, 99, 100, 100],
    '100 solo dall’ultima soglia',
  )
  assert.equal(curveAccuracy([], 5), 0)
})

test('sequenze generate: 5, 7, 9… lampi, sempre una faccia due volte, mai tre di fila', () => {
  for (let n = 0; n < 40; n++) {
    const { sequences } = generateLightsData()
    assert.deepEqual(
      sequences.map((s) => s.length),
      LEVELS.map((l) => l.flashes),
    )
    assert.deepEqual(
      sequences.slice(0, 4).map((s) => s.length),
      [5, 7, 9, 11],
    )
    assert.equal(sequences.length, ENDLESS_LEVELS)
    for (const [level, s] of sequences.entries()) {
      assert.ok(s.every((f) => Number.isInteger(f) && f >= 0 && f < FACES))
      assert.ok(new Set(s).size < s.length, 'una faccia si accende due volte')
      assert.ok(!s.some((f, i) => i > 1 && s[i - 1] === f && s[i - 2] === f), 'mai tre volte di fila')
      const double = s.some((f, i) => i > 0 && s[i - 1] === f)
      assert.equal(double, level > 0, 'dal secondo livello due lampi di fila sulla stessa faccia')
    }
  }
})

test('sempre più difficile: più lampi, più veloci e meno tempo per lampo, ma la stessa faccia resta distinguibile', () => {
  const perTap = (i: number) => LEVELS[i]!.answerMs / LEVELS[i]!.flashes
  for (let i = 1; i < LEVELS.length; i++) {
    assert.ok(LEVELS[i]!.flashes > LEVELS[i - 1]!.flashes)
    assert.ok(LEVELS[i]!.flashMs <= LEVELS[i - 1]!.flashMs)
    assert.ok(perTap(i) <= perTap(i - 1), 'meno tempo per ogni tocco')
    if (i < 5) assert.ok(LEVELS[i]!.flashMs < LEVELS[i - 1]!.flashMs && perTap(i) < perTap(i - 1), 'all’inizio cambia a ogni livello')
  }
  assert.ok(
    LEVELS.every((l) => l.flashMs >= 200 && perTap(LEVELS.indexOf(l)) >= 500),
    'un lampo si vede sempre e un tocco si fa sempre in tempo',
  )
  assert.ok(
    LEVELS.every((l) => l.gapMs >= 250),
    'il buio fra due lampi si vede',
  )
  assert.deepEqual(
    LIGHTS_LIMITS_MS,
    LEVELS.map((l) => watchMs(l) + l.answerMs),
  )
})

test('in gara: una sequenza alla volta, mandata solo quando comincia', async () => {
  const s = await setup({ games: [lightsGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca', 'sara')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<LightsData>
  assert.deepEqual([challenge.game.id, challenge.data], ['luci', null], 'le sequenze non si vedono prima di cominciare')
  const { sequences } = s.ctx.daos.challenges.find(group.id, date)!.data as LightsData
  const attempt = `${base}/challenges/${date}/attempt`

  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<LightsRound>
  assert.deepEqual(
    [first.total, first.current?.view, first.current?.limitMs],
    [ENDLESS_LEVELS, { ...LEVELS[0], sequence: sequences[0] }, LIGHTS_LIMITS_MS[0]],
  )
  assert.ok(!JSON.stringify(first).includes(JSON.stringify(sequences[1])), 'della sequenza dopo non si sa niente')
  assert.equal(
    (await vale!.call('POST', `${attempt}/move`, { move: [0, 1, 2, 3, 4, 5] })).body.error.code,
    'INVALID_MOVE',
    'più tocchi che lampi',
  )
  assert.equal((await vale!.call('POST', `${attempt}/move`, { move: [6] })).status, 400, 'una faccia che non c’è')

  // Vale supera tre sequenze e sbaglia il secondo lampo della quarta; Luca lascia finire il tempo nella prima.
  const wrong = (f: number) => (f + 1) % FACES
  const valeTaps = [...sequences.slice(0, 3), [sequences[3]![0]!, wrong(sequences[3]![1]!)]]
  const end = (await s.playRounds(vale!, group.id, valeTaps)).body as AttemptDto<LightsRound>
  assert.deepEqual([end.finished, end.current, end.done.length], [true, null, 4], 'al primo errore la partita è finita')
  assert.equal((await vale!.call('POST', `${attempt}/next`, {})).body.current, null, 'e non si va avanti')
  await s.playRounds(luca!, group.id, [sequences[0]!.slice(0, 2), null])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<LightsData>
  assert.equal(seen.bestScore, null, 'senza fine non c’è un massimo')
  const padded = (taps: number[][]) => ({ taps: sequences.map((_, i) => taps[i] ?? []) })
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.position, e.score, e.tiebreak, e.accuracy, e.move]),
    [
      ['vale', 1, 5 + 7 + 9 + 1, 0, 61, padded(valeTaps)],
      ['luca', 2, 2, 0, 10, padded([sequences[0]!.slice(0, 2)])],
    ],
  )
})
