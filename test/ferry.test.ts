import assert from 'node:assert/strict'
import { test } from 'node:test'
import { generateFerryMap, isInteresting } from '../server/games/ferryGenerator.ts'
import { allRoutes, bestScore, checkRoute, PRACTICE_MAP, tapStop, type FerryMap } from '../shared/ferry.ts'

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
