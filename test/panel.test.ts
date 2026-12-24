import assert from 'node:assert/strict'
import { test } from 'node:test'
import { panelGame } from '../server/games/panel.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptablePanel,
  advance,
  canTake,
  countPrizes,
  ENOUGH,
  generatePanelData,
  KINDS,
  LEVELS,
  lineOf,
  NEXT_MS,
  opening,
  PANEL_LIMIT_MS,
  panelAccuracy,
  panelMoveSchema,
  planOf,
  playPanel,
  progressOf,
  replay,
  standing,
  START_MS,
  step,
  type PanelData,
  type PanelLevel,
  type Step,
} from '../shared/panel.ts'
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
const DAYS = Array.from({ length: 30 }, (_, i) => generatePanelData(seeded(i)))

/** Il pannello dell'esempio, tre per tre: 0-3-4-7 vince tutti e due i premi. */
const plain: PanelLevel = {
  size: 3,
  cells: [0, 5, 3, 2, 4, 0, 3, 1, 5],
  prizes: [
    { figures: [0, 2, 4], coins: 150 },
    { figures: [4, 1], coins: 100 },
  ],
  moves: 5,
  way: [0, 3, 4, 7],
  limitMs: 20_000,
}
const simple: PanelData = { levels: [plain, plain] }
/** Tocca queste caselle, una ogni 500 ms. */
const taps = (from: number, ...cells: number[]): Step[] => cells.map((cell, i) => [from + i * 500, cell])
const run = (...steps: Step[]) => replay(simple, { steps })

test('ogni pannello ha una strada che vince tutti i premi, dentro le mosse', () => {
  for (const { levels } of [...DAYS, ...[0, 0.5, 0.999].map((x) => generatePanelData(() => x))]) {
    assert.equal(levels.length, LEVELS)
    for (const [n, level] of levels.entries()) {
      const plan = planOf(n)
      assert.deepEqual([level.size, level.moves, level.limitMs, level.way.length], [plan.size, plan.moves, plan.limitMs, plan.way])
      assert.ok(level.cells.length === plan.size ** 2 && level.cells.every((kind) => kind >= 0 && kind < KINDS))
      assert.ok(level.way.length <= level.moves)
      level.way.forEach((cell, i) => assert.ok(canTake(level.size, level.way.slice(0, i), cell)))
      assert.ok(
        standing(level, level.way).every((one) => one.won),
        `livello ${n + 1}: si vince tutto`,
      )
      assert.deepEqual(level.prizes.map((one) => one.figures.length).sort(), [...plan.lengths].sort())
      assert.deepEqual(level.prizes.map((one) => one.coins), [100, 150, 200].slice(0, level.prizes.length)) // prettier-ignore
    }
  }
})

test('i premi sono diversi fra loro, e per averli tutti le figure devono servire due volte', () => {
  for (const { levels } of DAYS)
    for (const { prizes, moves } of levels) {
      const texts = prizes.map((one) => one.figures.join(''))
      texts.forEach((a, i) => texts.forEach((b, j) => assert.ok(i === j || !a.includes(b))))
      if (prizes.length === 3 && prizes[0]!.figures.length === 3) assert.ok(texts.join('').length > moves)
      for (const { figures } of prizes) assert.ok(figures.every((one, i) => one !== figures[i + 1]))
    }
})

test('una volta la riga, una volta la colonna, e mai due volte la stessa casella', () => {
  assert.deepEqual([lineOf(3, []), lineOf(3, [1]), lineOf(3, [1, 7])], [[0, 1, 2], [1, 4, 7], [6, 7, 8]]) // prettier-ignore
  assert.ok(canTake(3, [1], 4) && !canTake(3, [1], 1) && !canTake(3, [1], 0))
  assert.deepEqual([run([START_MS, 3]), run(...taps(START_MS, 0, 1)), run(...taps(START_MS, 0, 3, 3))], [null, null, null])
})

test('un premio vale solo se la sua fila è tutta di seguito', () => {
  assert.equal(progressOf([0, 2, 4], [0, 2, 4]), 3)
  assert.equal(progressOf([0, 2, 4], [5, 0, 2, 4, 1]), 3, 'anche in mezzo')
  assert.equal(progressOf([0, 2, 4], [0, 2, 1, 4]), 0, 'con un buco no')
  assert.equal(progressOf([0, 2, 4], [0, 2, 0]), 1, 'si può ricominciare')
  assert.equal(progressOf([0, 0, 1], [0, 0, 0]), 2, 'le ultime due sono già buone')
  const states = standing({ ...plain, moves: 3 }, [0, 6])
  assert.deepEqual(states, [{ done: 0, won: false, lost: true }, { done: 0, won: false, lost: true }]) // prettier-ignore
})

test('tutti i premi: si va avanti da soli, e contano mosse e tempo risparmiati', () => {
  const some = taps(START_MS, 0, 3, 4).reduce((now, one) => step(simple, now, one)!, opening(simple))
  assert.deepEqual([some.level, some.coins, some.over], [0, 150, null], 'il primo premio è già in cassa')
  const won = step(simple, some, [START_MS + 10_000, 7])!
  // 250 di premi, 30 per metà del tempo, 10 per la mossa che avanza.
  assert.deepEqual(won.closed, [{ level: 0, path: [0, 3, 4, 7], won: 2, ms: 10_000, coins: 290 }])
  assert.deepEqual([won.level, won.coins, won.path, won.start], [1, 290, [], START_MS + 10_000 + NEXT_MS])
  // Chi si accontenta tiene il premio vinto e metà del bonus di tempo, ma non quello delle mosse.
  const enough = step(simple, some, [START_MS + 10_000, ENOUGH])!
  assert.deepEqual([enough.level, enough.coins], [1, 165])
  assert.equal(step(simple, opening(simple), [START_MS, ENOUGH]), null, 'senza premi non si va avanti')
})

test('nessun premio, o niente tempo: è finita, ma i premi già vinti restano', () => {
  const lost = run(...taps(START_MS, 2, 8, 7, 1))!
  assert.deepEqual([lost.over!.why, lost.coins, lost.level], ['premi', 0, 0])
  const late = run(...taps(START_MS, 0, 3, 4))!
  assert.deepEqual([late.over, late.coins], [{ why: 'tempo', at: START_MS + 20_000 }, 150])
  assert.equal(advance(opening(simple), START_MS + 19_999).over, null)
  const second = START_MS + 1_500 + NEXT_MS
  assert.equal(run(...taps(START_MS, 0, 3, 4, 7), ...taps(second, 0, 3, 4, 7))!.over!.why, 'finito')
})

test('sempre più difficile, poco alla volta, e chi è più bravo va più avanti', () => {
  for (let n = 1; n < LEVELS; n++) {
    const [a, b] = [planOf(n - 1), planOf(n)]
    assert.ok(b.limitMs < a.limitMs && b.limitMs > a.limitMs * 0.88)
    assert.ok(b.size >= a.size && b.way >= a.way && b.lengths.length >= a.lengths.length)
  }
  const scores = [
    { look: 12_000, sight: 0.1 },
    { look: 7_500, sight: 0.3 },
    { look: 5_000, sight: 0.55 },
    { look: 3_000, sight: 0.8 },
  ].map((skill, i) => {
    const random = seeded(40 + i)
    return DAYS.slice(0, 16).map((data) => replay(data, playPanel(data, { ...skill, random }))!.coins)
  })
  const means = scores.map((list) => list.reduce((a, b) => a + b, 0) / list.length)
  assert.deepEqual([...means].sort((a, b) => a - b), means) // prettier-ignore
  assert.ok(means[2]! > 1_500 && means[2]! < 2_900, `il giocatore medio: ${means[2]}`)
  assert.ok(new Set(scores[2]).size >= 15, 'i pareggi sono rari')
  assert.deepEqual([panelAccuracy(0), panelAccuracy(5_000)], [0, 100])
})

test('contano i gettoni, poi il tempo; le mosse impossibili non passano', () => {
  const score = (...steps: Step[]) => countPrizes(simple, { steps })
  assert.deepEqual(score(), { score: 0, tiebreak: 0 })
  assert.ok(score(...taps(START_MS, 0, 3, 4, 7))!.tiebreak > score(...taps(START_MS + 10, 0, 3, 4, 7))!.tiebreak)
  assert.equal(score([START_MS - 1, 0]), null, 'prima della partenza')
  assert.equal(score([START_MS + 20_000, 0]), null, 'a tempo finito')
  assert.equal(score([START_MS + 5, 0], [START_MS + 5, 3]), null, 'due caselle nello stesso istante')
  assert.equal(score(...taps(START_MS, 0, 3, 4, 7), [START_MS + 1_500 + NEXT_MS - 1, 0]), null, 'prima del pannello nuovo')
  for (const one of [[0], [0.5, 0], [0, -2], [0, 36], [PANEL_LIMIT_MS + 1, 0]])
    assert.equal(panelMoveSchema.safeParse({ steps: [one] }).success, false)
  const move = { steps: [[START_MS + 3_000, 0]] as Step[] }
  assert.ok(acceptablePanel(simple, move, START_MS + 3_000) && !acceptablePanel(simple, move, START_MS + 1_400))
})

test('in gara: un turno solo, e i gettoni li conta il server', async () => {
  const s = await setup({ games: [panelGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<PanelData>
  assert.deepEqual([challenge.game.id, challenge.data], ['pannello', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as PanelData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<PanelData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, PANEL_LIMIT_MS])
  const move = playPanel(data, { look: 2_500, sight: 0.8, random: seeded(3) })
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'una partita intera in un istante')
  s.clock.advance(move.steps.at(-1)![0])
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<PanelData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ steps: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<PanelData>
  const scores = Object.fromEntries(seen.entries.map((e) => [e.player.name, e.score]))
  assert.deepEqual(scores, { vale: countPrizes(data, move)!.score, luca: 0 })
  assert.ok(scores.vale! > 100)
})
