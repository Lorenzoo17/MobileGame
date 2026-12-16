import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ferryGame } from '../server/games/ferry.ts'
import { generateFerryMap, isInteresting } from '../server/games/ferryGenerator.ts'
import type { ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import { allRoutes, bestScore, checkRoute, PRACTICE_MAP, tapStop, type FerryMap } from '../shared/ferry.ts'
import { accuracyOf } from '../shared/games.ts'
import { setup } from './setup.ts'

/** La mappa esatta di pagina 7 del PDF. */
const PDF_MAP: FerryMap = {
  ...PRACTICE_MAP,
  stops: PRACTICE_MAP.stops.map((s) => (s.id === 'mercato' ? { ...s, passengers: 3 } : s)),
  links: PRACTICE_MAP.links.map((l) => {
    if (l.from === 'mercato') return { ...l, cost: 2 }
    return l.from === 'spiaggia' ? { ...l, cost: 3 } : l
  }),
}

test('soluzione del PDF: 5 di carburante, 6 passeggeri', () => {
  const check = checkRoute(PDF_MAP, ['porto', 'faro', 'cantiere', 'boa'])
  assert.deepEqual(check, { fuelUsed: 5, passengers: 6, arrived: true, valid: true })
  assert.equal(bestScore(PDF_MAP), 6)
  assert.equal(checkRoute(PDF_MAP, ['porto', 'faro', 'mercato', 'boa']).passengers, 5)
})

test('mappa di prova: la rotta più ricca finisce il carburante', () => {
  assert.equal(checkRoute(PRACTICE_MAP, ['porto', 'faro', 'mercato', 'boa']).valid, false)
  assert.equal(bestScore(PRACTICE_MAP), 6)
})

test('rotte non valide', () => {
  for (const route of [[], ['porto'], ['porto', 'boa'], ['cantiere', 'boa'], ['porto', 'faro'], ['porto', 'faro', 'boh', 'boa'],
    ['porto', 'faro', 'cantiere', 'boa', 'boa'], ['porto', 'faro', 'faro', 'cantiere', 'boa']]) {
    assert.equal(checkRoute(PDF_MAP, route).valid, false, route.join('>'))
  }
})

test('il tocco aggiunge, devia, torna indietro o viene rifiutato', () => {
  assert.deepEqual(tapStop(PDF_MAP, ['porto'], 'faro'), ['porto', 'faro'])
  assert.deepEqual(tapStop(PDF_MAP, ['porto', 'faro', 'mercato'], 'cantiere'), ['porto', 'faro', 'cantiere'])
  assert.deepEqual(tapStop(PDF_MAP, ['porto', 'faro', 'mercato'], 'porto'), ['porto'])
  assert.equal(tapStop(PDF_MAP, ['porto'], 'boa'), null)
})

test('300 mappe generate: tutte giocabili e interessanti', () => {
  const start = performance.now()
  for (let i = 0; i < 300; i++) {
    const map = generateFerryMap()
    assert.ok(isInteresting(map))
    assert.equal(allRoutes(map).length, 12)
    assert.equal(new Set(map.stops.map((s) => s.id)).size, map.stops.length)
  }
  const average = (performance.now() - start) / 300
  assert.ok(average < 50, `troppo lento: ${average} ms a mappa`)
})

test('in gara: il server ricalcola passeggeri, carburante e precisione dalla rotta', async () => {
  const s = await setup({ games: [ferryGame] })
  const { people: [vale, luca], base, today } = await s.groupOf('vale', 'luca', 'sara')
  const { date } = await today()
  const map = ((await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<FerryMap>).data!
  const checked = allRoutes(map).map((route) => ({ route, ...checkRoute(map, route) }))
  const valid = checked.filter((r) => r.valid).sort((a, b) => b.passengers - a.passengers)
  const [best, worst, tooFar] = [valid[0]!, valid.at(-1)!, checked.find((r) => !r.valid)!]
  const results = `${base}/challenges/${date}/results`

  assert.equal((await vale!.call('POST', results, { route: tooFar.route })).body.error.code, 'INVALID_MOVE', 'carburante finito')
  assert.equal((await vale!.call('POST', results, { route: ['porto', 'boa'] })).status, 422, 'salto')
  assert.equal((await vale!.call('POST', results, { route: best.route, passengers: 99 })).status, 400, 'passeggeri inventati')

  await vale!.call('POST', results, { route: best.route })
  await luca!.call('POST', results, { route: worst.route })
  const seen = (await vale!.call('GET', results)).body as ChallengeResultsDto
  assert.equal(seen.game.id, 'traghetto')
  assert.equal(seen.bestScore, bestScore(map))
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.score, e.tiebreak, e.accuracy]),
    [
      ['vale', best.passengers, map.fuel - best.fuelUsed, 100],
      ['luca', worst.passengers, map.fuel - worst.fuelUsed, accuracyOf(worst.passengers, best.passengers)],
    ],
  )
})
