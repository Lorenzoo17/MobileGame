import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sliceGame } from '../server/games/slice.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  cutErrors,
  divides,
  errorOf,
  generateSliceData,
  idealCut,
  isPercent,
  portionName,
  shareOf,
  SLICE_LIMITS_MS,
  SLICE_SCORE_BASE,
  sliceAccuracy,
  WORST_CUT,
  type Cake,
  type Cut,
  type SliceData,
} from '../shared/slice.ts'
import { setup } from './setup.ts'

const across = (y: number): Cut => ({ a: { x: 0, y }, b: { x: 100, y } })
const torta: Cake = { kind: 'torta', portion: [1, 3] }

test('metà esatta: torta, crostata storta e ciambella con il buco al centro', () => {
  assert.equal(shareOf(torta, across(50)).toFixed(2), '50.00')
  assert.equal(shareOf({ kind: 'crostata', portion: [1, 2], angle: 30 }, across(50)).toFixed(2), '50.00')
  assert.equal(shareOf({ kind: 'ciambella', portion: [1, 2], hole: { x: 50, y: 50, r: 15 } }, across(50)).toFixed(2), '50.00')
})

test('il buco non conta: se è fuori centro, la stessa linea dà fette diverse', () => {
  const sopra: Cake = { kind: 'ciambella', portion: [1, 2], hole: { x: 50, y: 40, r: 15 } }
  const share = shareOf(sopra, across(50))
  assert.ok(share > 55, `la parte senza buco è più grande: ${share}`)
})

test('lo scarto vale per la fetta più vicina alla richiesta, da qualunque lato si tagli', () => {
  const cut = idealCut(torta, 30)
  assert.equal(errorOf(torta, cut), 0, 'taglio perfetto')
  const reversed = { a: cut.b, b: cut.a }
  assert.equal(errorOf(torta, reversed), 0, 'girato al contrario')
  assert.equal(errorOf(torta, across(50)), 167, 'a metà: 50 − 33,3 = 16,7 punti')
})

test('tagli non validi: un tocco, una linea fuori dal dolce, un dolce senza taglio', () => {
  assert.equal(divides(torta, { a: { x: 50, y: 50 }, b: { x: 51, y: 51 } }), false, 'troppo corto')
  assert.equal(divides(torta, across(95)), false, 'non tocca il dolce')
  const data = generateSliceData()
  const good = data.cakes.map((cake) => idealCut(cake, 10))
  assert.ok(cutErrors(data, good))
  assert.equal(cutErrors(data, good.slice(0, 2)), null)
  assert.equal(cutErrors(data, [good[0]!, across(98), good[2]!]), null)
})

test('punteggio, spareggio e precisione: 100 solo con tre tagli perfetti', () => {
  const data = generateSliceData()
  const perfect = sliceGame.evaluate(data, { cuts: data.cakes.map((c) => idealCut(c, 45)) })!
  assert.deepEqual(perfect, { score: SLICE_SCORE_BASE, tiebreak: WORST_CUT })
  assert.equal(sliceGame.accuracy(data, perfect, { cuts: [] }), 100)
  const slightly = data.cakes.map((c, i) => idealCut(c, 45, i === 2 ? 1 : 0))
  const outcome = sliceGame.evaluate(data, { cuts: slightly })!
  const worst = errorOf(data.cakes[2]!, slightly[2]!)
  assert.ok(worst > 0)
  assert.deepEqual(outcome, { score: SLICE_SCORE_BASE - worst, tiebreak: WORST_CUT - worst })
  assert.equal(sliceAccuracy(1), 99, 'anche 0,1 di scarto non è perfetto')
  assert.equal(sliceAccuracy(75), 90, '2,5 punti di media = 90')
  assert.equal(sliceAccuracy(1000), 0)
})

test('sfide generate: tre dolci sempre nello stesso ordine, richieste a parole', () => {
  for (let i = 0; i < 300; i++) {
    const { cakes } = generateSliceData()
    assert.deepEqual(cakes.map((c) => c.kind), ['torta', 'crostata', 'ciambella'])
    const donut = cakes[2]
    assert.ok(donut?.kind === 'ciambella' && Math.hypot(donut.hole.x - 50, donut.hole.y - 50) + donut.hole.r < 36, 'il buco sta dentro')
    const tart = cakes[1]
    assert.ok(tart?.kind === 'crostata' && Math.abs(tart.angle) >= 12 && Math.abs(tart.angle) <= 38, 'storta, ma non troppo')
  }
  assert.deepEqual([[1, 3], [5, 8], [3, 4], [7, 10], [37, 100]].map((p) => portionName(p as [number, number])),
    ['un terzo', 'cinque ottavi', 'tre quarti', 'il 70%', 'il 37%'])
})

test('richieste sempre più difficili da un dolce all’altro, sopra e sotto la metà', () => {
  const targets: number[][] = [[], [], []]
  for (let i = 0; i < 400; i++) {
    const { cakes } = generateSliceData()
    const [torta, crostata, ciambella] = cakes.map((c) => c.portion) as [[number, number], [number, number], [number, number]]
    assert.ok(!isPercent(torta) && [3, 4, 8].includes(torta[1]), 'la torta chiede una frazione facile, a parole')
    assert.ok(crostata[1] === 10 && crostata[0] !== 5, 'la crostata chiede un numero di decimi, mai la metà')
    assert.ok(ciambella[1] === 100 && ciambella[0] % 5 !== 0 && ciambella[0] >= 12 && ciambella[0] <= 89, 'la ciambella una percentuale storta')
    cakes.forEach((c, k) => targets[k]!.push((100 * c.portion[0]) / c.portion[1]))
  }
  for (const list of targets) assert.ok(list.some((t) => t < 50) && list.some((t) => t > 50), 'più e meno di metà')
  assert.ok(SLICE_LIMITS_MS.every((ms, i) => i === 0 || ms < SLICE_LIMITS_MS[i - 1]!), 'sempre meno tempo')
})

test('allo scadere senza un taglio, quel dolce vale lo scarto massimo', () => {
  const data = generateSliceData()
  const cuts = data.cakes.map((c, i) => (i === 1 ? null : idealCut(c, 30)))
  assert.deepEqual(cutErrors(data, cuts), [0, WORST_CUT, 0])
  assert.deepEqual(sliceGame.evaluate(data, { cuts }), { score: SLICE_SCORE_BASE - WORST_CUT, tiebreak: 0 })
})

test('in gara: un dolce alla volta, il server ricalcola gli scarti, e niente si vede prima del tempo', async () => {
  const s = await setup({ games: [sliceGame] })
  const { people: [vale, luca], base, group, today } = await s.groupOf('vale', 'luca', 'sara')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<SliceData>
  assert.equal(challenge.game.id, 'fetta')
  assert.equal(challenge.data, null, 'i dolci non si vedono prima di cominciare')
  const { cakes } = s.ctx.daos.challenges.find(group.id, date)!.data as SliceData
  const results = `${base}/challenges/${date}/results`
  const attempt = `${base}/challenges/${date}/attempt`

  assert.equal((await vale!.call('POST', results, { cuts: cakes.map((c) => idealCut(c, 10)) })).body.error.code, 'TIMED_GAME', 'niente tagli tutti insieme')
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto
  assert.deepEqual([first.total, first.done, first.current?.view, first.current?.limitMs], [3, [], cakes[0], SLICE_LIMITS_MS[0]])
  assert.equal(JSON.stringify(first).includes('crostata'), false, 'del dolce dopo non si sa niente')
  assert.equal((await vale!.call('POST', `${attempt}/move`, { move: across(99) })).body.error.code, 'INVALID_MOVE', 'fuori dal dolce')
  assert.equal((await vale!.call('POST', `${attempt}/move`, { move: { ...across(50), score: 0 } })).status, 400, 'scarto inventato')

  const perfect = cakes.map((c) => idealCut(c, 60))
  const sloppy = cakes.map((c, i) => (i === 2 ? null : idealCut(c, 60, 3)))
  const end = (await s.playRounds(vale!, group.id, perfect)).body as AttemptDto
  assert.deepEqual([end.finished, end.forfeit, end.done.length], [true, false, 3])
  assert.equal((await luca!.call('GET', results)).body.entries[0].move, null, 'i tagli si vedono solo dopo aver giocato')
  assert.equal((await luca!.call('GET', results)).body.data, null, 'e anche i dolci')
  await s.playRounds(luca!, group.id, sloppy)

  const seen = (await vale!.call('GET', results)).body as ChallengeResultsDto
  const errors = cakes.map((c, i) => (sloppy[i] ? errorOf(c, sloppy[i]) : WORST_CUT))
  const total = errors.reduce((a, b) => a + b, 0)
  assert.equal(seen.bestScore, null, 'nessun "massimo" da mostrare')
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.position, e.score, e.tiebreak, e.accuracy, e.forfeit]),
    [
      ['vale', 1, SLICE_SCORE_BASE, WORST_CUT, 100, false],
      ['luca', 2, SLICE_SCORE_BASE - total, WORST_CUT - Math.max(...errors), sliceAccuracy(total), false],
    ],
  )
})
