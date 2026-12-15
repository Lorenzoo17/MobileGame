import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ChallengeDto, ChallengeResultsDto, StandingDto } from '../shared/api.ts'
import { allRoutes, checkRoute, type FerryMap } from '../shared/ferry.ts'
import { accuracyOf } from '../shared/games.ts'
import { dayPoints } from '../shared/season.ts'
import { setup } from './setup.ts'

const routesOf = (map: FerryMap) => {
  const checked = allRoutes(map).map((route) => ({ route, ...checkRoute(map, route) }))
  const valid = checked.filter((r) => r.valid).sort((a, b) => b.passengers - a.passengers)
  return { best: valid[0], worst: valid.at(-1)!, tooFar: checked.find((r) => !r.valid)! }
}

async function groupOfThree() {
  const s = await setup()
  const vale = await s.user('vale')
  const luca = await s.user('luca')
  const sara = await s.user('sara')
  const group = await s.newGroup(vale)
  for (const p of [luca, sara]) await p.join(group.invite!.code)
  const base = `/groups/${group.id}`
  const { date } = (await vale.call('GET', `${base}/today`)).body
  const challenge = (await vale.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto
  return { ...s, vale, luca, sara, group, base, date, map: challenge.data as FerryMap, results: `${base}/challenges/${date}/results` }
}

test('una giornata intera: giocano in tre, poi si aggiornano risultati e classifica', async () => {
  const { vale, luca, sara, base, date, map, results } = await groupOfThree()
  const { best, worst } = routesOf(map)
  assert.deepEqual((await luca.call('GET', `${base}/challenges/${date}`)).body.data, map, 'stessa mappa per tutti')
  const pts = (beaten: number) => dayPoints(beaten, date)

  const first = await vale.call('POST', results, { route: best.route })
  assert.equal(first.status, 201)
  assert.equal(first.body.entries[0].score, best.passengers)
  assert.equal(first.body.closed, false)
  assert.equal(first.body.bestScore, best.passengers, 'chi ha giocato vede il massimo')
  assert.equal(first.body.entries[0].accuracy, 100, 'perfetta anche da soli')
  assert.equal(first.body.entries[0].points, pts(0), 'da sola prende solo i punti per aver giocato')
  assert.deepEqual((await vale.call('GET', `${base}/today`)).body.mine, { score: best.passengers, accuracy: 100, points: pts(0) })
  assert.equal(first.body.waiting.length, 2)

  await luca.call('POST', results, { route: worst.route })
  const open = (await vale.call('GET', `${base}/leaderboard`)).body
  assert.equal(open.provisional, true)
  assert.deepEqual(
    open.standings.map((s: StandingDto) => [s.player.name, s.points, s.waitingToday]),
    [['vale', pts(1), false], ['luca', pts(0), false], ['sara', 0, true]],
    'manca Sara: la classifica è provvisoria',
  )
  assert.ok(!JSON.stringify(open).includes('"score"'), 'la classifica non rivela i passeggeri a chi deve giocare')

  await sara.call('POST', results, { route: best.route })
  const closed = (await luca.call('GET', results)).body as ChallengeResultsDto
  assert.equal(closed.closed, true)
  assert.equal(closed.season, 'current')
  assert.equal(closed.bestScore, best.passengers)
  assert.deepEqual(closed.entries.map((e) => [e.player.name, e.position, e.points]).sort(), [['luca', 3, pts(0)], ['sara', 1, pts(1)], ['vale', 1, pts(1)]])
  const lucaEntry = closed.entries.find((e) => e.player.name === 'luca')!
  assert.deepEqual(lucaEntry.move, { route: worst.route })
  assert.equal(lucaEntry.accuracy, accuracyOf(worst.passengers, best.passengers))

  const board = (await vale.call('GET', `${base}/leaderboard`)).body
  assert.equal(board.provisional, false)
  assert.deepEqual(board.standings.map((s: { points: number }) => s.points), [pts(1), pts(1), pts(0)])
})

test('i punteggi si vedono subito, le rotte degli altri solo dopo aver giocato', async () => {
  const { vale, luca, base, map, results } = await groupOfThree()
  const best = routesOf(map).best
  await vale.call('POST', results, { route: best.route })
  const peek = await luca.call('GET', results)
  assert.equal(peek.status, 200)
  assert.deepEqual(peek.body.entries.map((e: { score: number; move: unknown }) => [e.score, e.move]), [[best.passengers, null]])
  assert.ok(!JSON.stringify(peek.body).includes('"route"'), 'nessuna rotta prima di giocare')
  const today = (await luca.call('GET', `${base}/today`)).body
  assert.equal(today.playedIds.length, 1)
  assert.equal(today.mine, null)
  assert.ok(!JSON.stringify(today).includes('"score"'))
})

test('imbrogliare non funziona', async () => {
  const { vale, map, results, base } = await groupOfThree()
  const { best, tooFar } = routesOf(map)
  assert.equal((await vale.call('POST', results, { route: tooFar.route })).body.error.code, 'INVALID_MOVE')
  assert.equal((await vale.call('POST', results, { route: ['porto', 'boa'] })).status, 422, 'salto')
  assert.equal((await vale.call('POST', results, { route: best.route, score: 999 })).status, 400, 'punteggio inventato')
  assert.equal((await vale.call('POST', `${base}/challenges/2020-01-01/results`, { route: best.route })).body.error.code, 'CHALLENGE_CLOSED')
  assert.equal((await vale.call('POST', `${base}/challenges/2099-01-01/results`, { route: best.route })).status, 409)
  assert.equal((await vale.call('GET', `${base}/challenges/2099-01-01`)).status, 404, 'niente anteprime del futuro')
  assert.equal((await vale.call('GET', `${base}/challenges/2026-02-31`)).status, 400)
})

test('un solo invio, anche con due tocchi insieme', async () => {
  const { db, vale, map, results } = await groupOfThree()
  const { best, worst } = routesOf(map)
  const both = await Promise.all([vale.call('POST', results, { route: worst.route }), vale.call('POST', results, { route: best.route })])
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409])
  assert.equal((db.prepare('SELECT count(*) n FROM results').get() as { n: number }).n, 1)
})

test('chi è fuori dal gruppo non vede né gioca', async () => {
  const { user, map, results, base, date } = await groupOfThree()
  const intruder = await user('intruso')
  assert.equal((await intruder.call('GET', `${base}/challenges/${date}`)).status, 404)
  assert.equal((await intruder.call('GET', results)).status, 404)
  assert.equal((await intruder.call('POST', results, { route: routesOf(map).best.route })).status, 404)
})

test('il giorno dopo si rivede la sfida passata, anche senza aver giocato', async () => {
  const { db, vale, luca, map, results, base, date } = await groupOfThree()
  await vale.call('POST', results, { route: routesOf(map).best.route })
  db.exec("UPDATE challenges SET day = '2026-01-05'; UPDATE results SET day = '2026-01-05'")
  const today = (await luca.call('GET', `${base}/today`)).body
  assert.equal(today.date, date)
  assert.equal(today.previousDate, '2026-01-05')
  const past = (await luca.call('GET', `${base}/challenges/2026-01-05/results`)).body
  assert.equal(past.closed, true)
  assert.equal(past.entries.length, 1)
})
