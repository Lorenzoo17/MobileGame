import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ChallengeResultsDto, StandingDto } from '../shared/api.ts'
import { dayPoints } from '../shared/season.ts'
import { setup } from './setup.ts'
import { TEST_MAX } from './testGame.ts'

// Le funzioni comuni a tutti i giochi, provate con il gioco di prova: il numero scelto è il punteggio.

async function groupOfThree(at?: string) {
  const s = await setup({ at })
  const g = await s.groupOf('vale', 'luca', 'sara')
  const { date } = await g.today()
  return { ...s, ...g, vale: g.people[0]!, luca: g.people[1]!, sara: g.people[2]!, date, results: `${g.base}/challenges/${date}/results` }
}

test('una giornata intera: giocano in tre, poi si aggiornano risultati e classifica', async () => {
  const { vale, luca, sara, base, date, play, results } = await groupOfThree()
  const pts = (accuracy: number, beaten: number) => dayPoints(accuracy, beaten, date)
  assert.deepEqual((await luca.call('GET', `${base}/challenges/${date}`)).body.data, { max: TEST_MAX }, 'stessa sfida per tutti')

  const first = await play(vale, 10)
  assert.equal(first.status, 201)
  assert.equal(first.body.entries[0].score, 10)
  assert.equal(first.body.closed, false)
  assert.equal(first.body.bestScore, TEST_MAX, 'chi ha giocato vede il massimo')
  assert.equal(first.body.entries[0].accuracy, 100, 'perfetta anche da soli')
  assert.equal(first.body.entries[0].points, pts(100, 0), 'da sola prende solo i punti della precisione')
  assert.deepEqual((await vale.call('GET', `${base}/today`)).body.mine, { score: 10, accuracy: 100, points: pts(100, 0), forfeit: false })
  assert.equal(first.body.waiting.length, 2)

  await play(luca, 3)
  const open = (await vale.call('GET', `${base}/leaderboard`)).body
  assert.equal(open.provisional, true)
  assert.deepEqual(
    open.standings.map((s: StandingDto) => [s.player.name, s.points, s.waitingToday]),
    [['vale', pts(100, 1), false], ['luca', pts(30, 0), false], ['sara', 0, true]],
    'manca Sara: la classifica è provvisoria',
  )
  assert.ok(!JSON.stringify(open).includes('"score"'), 'la classifica non rivela i punteggi a chi deve giocare')

  await play(sara, 10)
  const closed = (await luca.call('GET', results)).body as ChallengeResultsDto
  assert.equal(closed.closed, true)
  assert.equal(closed.season, 'current')
  assert.deepEqual(closed.entries.map((e) => [e.player.name, e.position, e.points]).sort(), [['luca', 3, pts(30, 0)], ['sara', 1, pts(100, 1)], ['vale', 1, pts(100, 1)]])
  const lucaEntry = closed.entries.find((e) => e.player.name === 'luca')!
  assert.deepEqual(lucaEntry.move, { value: 3, spare: 0 })
  assert.equal(lucaEntry.accuracy, 30, 'la precisione la decide il gioco: qui 3 su 10')

  const board = (await vale.call('GET', `${base}/leaderboard`)).body
  assert.equal(board.provisional, false)
  assert.deepEqual(board.standings.map((s: { points: number }) => s.points), [pts(100, 1), pts(100, 1), pts(30, 0)])
})

test('a pari punteggio decide lo spareggio del gioco', async () => {
  const { vale, luca, play, results } = await groupOfThree()
  await play(vale, 7, 1)
  await play(luca, 7, 4)
  const seen = (await vale.call('GET', results)).body as ChallengeResultsDto
  assert.deepEqual(seen.entries.map((e) => [e.player.name, e.position, e.beaten]), [['luca', 1, 1], ['vale', 2, 0]])
})

test('i punteggi si vedono subito, le mosse degli altri solo dopo aver giocato', async () => {
  const { vale, luca, base, play, results } = await groupOfThree()
  await play(vale, 8)
  const peek = await luca.call('GET', results)
  assert.equal(peek.status, 200)
  assert.deepEqual(peek.body.entries.map((e: { score: number; move: unknown }) => [e.score, e.move]), [[8, null]])
  assert.ok(!JSON.stringify(peek.body).includes('"value"'), 'nessuna mossa prima di giocare')
  const today = (await luca.call('GET', `${base}/today`)).body
  assert.equal(today.playedIds.length, 1)
  assert.equal(today.mine, null)
  assert.ok(!JSON.stringify(today).includes('"score"'))
})

test('imbrogliare non funziona', async () => {
  const { vale, results, base } = await groupOfThree()
  assert.equal((await vale.call('POST', results, { value: 11 })).body.error.code, 'INVALID_MOVE', 'mossa che il gioco rifiuta')
  assert.equal((await vale.call('POST', results, { value: 'tanti' })).status, 400)
  assert.equal((await vale.call('POST', results, { value: 5, score: 999 })).status, 400, 'punteggio inventato')
  assert.equal((await vale.call('POST', results, { value: 5, accuracy: 100 })).status, 400, 'precisione inventata')
  assert.equal((await vale.call('POST', `${base}/challenges/2020-01-01/results`, { value: 5 })).body.error.code, 'CHALLENGE_CLOSED')
  assert.equal((await vale.call('POST', `${base}/challenges/2099-01-01/results`, { value: 5 })).status, 409)
  assert.equal((await vale.call('GET', `${base}/challenges/2099-01-01`)).status, 404, 'niente anteprime del futuro')
  assert.equal((await vale.call('GET', `${base}/challenges/2026-02-31`)).status, 400)
})

test('un solo invio, anche con due tocchi insieme', async () => {
  const { db, vale, play } = await groupOfThree()
  const both = await Promise.all([play(vale, 2), play(vale, 9)])
  assert.deepEqual(both.map((r) => r.status).sort(), [201, 409])
  assert.equal((db.prepare('SELECT count(*) n FROM results').get() as { n: number }).n, 1)
})

test('chi è fuori dal gruppo non vede né gioca', async () => {
  const { user, results, base, date } = await groupOfThree()
  const intruder = await user('intruso')
  assert.equal((await intruder.call('GET', `${base}/challenges/${date}`)).status, 404)
  assert.equal((await intruder.call('GET', results)).status, 404)
  assert.equal((await intruder.call('POST', results, { value: 10 })).status, 404)
})

test('il giorno dopo si rivede la sfida passata, anche senza aver giocato', async () => {
  const { clock, vale, luca, play, results, base } = await groupOfThree('2026-03-10T21:00:00+01:00')
  await play(vale, 6)
  clock.addDays(1)
  const today = (await luca.call('GET', `${base}/today`)).body
  assert.equal(today.date, '2026-03-11')
  assert.equal(today.previousDate, '2026-03-10')
  const past = (await luca.call('GET', results)).body
  assert.equal(past.closed, true)
  assert.equal(past.entries.length, 1)
  assert.equal((await luca.call('POST', results, { value: 10 })).body.error.code, 'CHALLENGE_CLOSED', 'ieri è ieri')
})
