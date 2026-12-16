import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lightsGame } from '../server/games/lights.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  countLights,
  FACES,
  generateLightsData,
  LEVELS,
  LIGHTS_LIMITS_MS,
  lightsAccuracy,
  longestRun,
  MAX_LIGHTS,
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

test('luci e serie: un tocco giusto nel posto giusto vale una luce', () => {
  assert.deepEqual(countLights(data, { taps: data.sequences }), { score: MAX_LIGHTS, tiebreak: 6 })
  assert.equal(MAX_LIGHTS, 15)
  // Un errore a metà spezza la serie, ma dopo si continua a contare.
  assert.deepEqual(
    countLights(data, {
      taps: [
        [0, 1, 0, 2],
        [3, 4, 4, 5, 1],
        [5, 2, 0, 0, 1, 4],
      ],
    }),
    { score: 13, tiebreak: 4 },
  )
  // Tocchi in meno (tempo finito) e tocchi spostati di un posto non valgono.
  assert.deepEqual(countLights(data, { taps: [[0, 1], [], [2, 2, 0, 1, 4]] }), { score: 3, tiebreak: 2 })
  assert.equal(countLights(data, { taps: [[0, 1, 0, 2, 3], [], []] }), null, 'più tocchi che lampi')
  assert.equal(countLights(data, { taps: [[], []] }), null, 'manca una sequenza')
  assert.equal(longestRun([true, true, false, true, true, true, false]), 3)
})

test('precisione: 100 solo con tutte e 15 le luci', () => {
  assert.deepEqual(
    [15, 14, 12, 0].map((l) => lightsAccuracy(l)),
    [100, 93, 80, 0],
  )
  const perfect = countLights(data, { taps: data.sequences })!
  assert.equal(lightsGame.accuracy(data, perfect, { taps: data.sequences }), 100)
})

test('sequenze generate: 4, 5 e 6 lampi, sempre una faccia due volte, mai tre di fila', () => {
  for (let n = 0; n < 300; n++) {
    const { sequences } = generateLightsData()
    assert.deepEqual(
      sequences.map((s) => s.length),
      [4, 5, 6],
    )
    for (const [level, s] of sequences.entries()) {
      assert.ok(s.every((f) => Number.isInteger(f) && f >= 0 && f < FACES))
      assert.ok(new Set(s).size < s.length, 'una faccia si accende due volte')
      assert.ok(!s.some((f, i) => i > 1 && s[i - 1] === f && s[i - 2] === f), 'mai tre volte di fila')
      const double = s.some((f, i) => i > 0 && s[i - 1] === f)
      assert.equal(double, level > 0, 'dal secondo livello due lampi di fila sulla stessa faccia')
    }
  }
})

test('sempre più difficile: lampi più veloci e meno tempo, ma la stessa faccia resta distinguibile', () => {
  for (let i = 1; i < LEVELS.length; i++) {
    assert.ok(LEVELS[i]!.flashMs < LEVELS[i - 1]!.flashMs)
    assert.ok(LEVELS[i]!.answerMs < LEVELS[i - 1]!.answerMs)
    assert.ok(LIGHTS_LIMITS_MS[i]! < LIGHTS_LIMITS_MS[i - 1]!)
  }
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
    [3, { ...LEVELS[0], sequence: sequences[0] }, LIGHTS_LIMITS_MS[0]],
  )
  assert.ok(!JSON.stringify(first).includes(JSON.stringify(sequences[1])), 'della sequenza dopo non si sa niente')
  assert.equal(
    (await vale!.call('POST', `${attempt}/move`, { move: [0, 1, 2, 3, 4] })).body.error.code,
    'INVALID_MOVE',
    'più tocchi che lampi',
  )
  assert.equal((await vale!.call('POST', `${attempt}/move`, { move: [6] })).status, 400, 'una faccia che non c’è')

  const sloppy = [sequences[0]!.slice(0, 2), sequences[1]!.map((f, i) => (i === 0 ? (f + 1) % FACES : f)), null]
  await s.playRounds(vale!, group.id, sequences)
  await s.playRounds(luca!, group.id, sloppy)
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<LightsData>
  assert.equal(seen.bestScore, MAX_LIGHTS)
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.position, e.score, e.tiebreak, e.accuracy, e.move]),
    [
      ['vale', 1, 15, 6, 100, { taps: sequences }],
      ['luca', 2, 6, 4, 40, { taps: [sequences[0]!.slice(0, 2), sloppy[1], []] }],
    ],
  )
})
