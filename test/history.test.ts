import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSeasonArchive } from '../server/services/seasonArchive.ts'
import type { ChallengeDto, ChallengeResultsDto, LeaderboardDto, TodayDto } from '../shared/api.ts'
import { seasonDates } from '../shared/season.ts'
import { ApiError } from '../src/api/http.ts'
import { retryWhenOffline } from '../src/api/retry.ts'
import { setup } from './setup.ts'

async function groupOf(names: string[], at = '2026-03-10T12:00:00+01:00') {
  const s = await setup({ at })
  const g = await s.groupOf(...names)
  const today = await g.today()
  return { ...s, ...g, today, results: `${g.base}/challenges/${today.date}/results` }
}

test('ogni sfida ha un suo ID, la versione delle regole e chiude a mezzanotte del gruppo', async () => {
  const { owner, base, today } = await groupOf(['vale'])
  const challenge = (await owner.call('GET', `${base}/challenges/${today.date}`)).body as ChallengeDto
  assert.match(challenge.id, /^[0-9a-f-]{36}$/)
  assert.equal(challenge.id, today.challengeId)
  assert.equal(challenge.rulesVersion, 1)
  assert.equal(challenge.game.id, 'prova')
  assert.equal(today.date, '2026-03-10')
  assert.equal(today.season.id, '2026-03')
  assert.equal(today.closesAt, Date.parse('2026-03-11T00:00:00+01:00'))
})

test('se il vincitore esce, il podio del mese scorso non cambia', async () => {
  const { clock, owner: vale, others: [luca, sara], base, play } = await groupOf(['vale', 'luca', 'sara'], '2026-02-27T20:00:00+01:00')
  await play(luca, 10)
  await play(sara, 9)
  await play(vale, 1)
  clock.set('2026-03-02T10:00:00+01:00') // il mese è finito
  // Esce prima che qualcuno apra la classifica: la classifica finale deve comunque averlo primo.
  assert.equal((await luca.call('DELETE', `${base}/members/${luca.me.id}`)).status, 204)
  const board = (await vale.call('GET', `${base}/leaderboard?season=previous`)).body as LeaderboardDto
  assert.equal(board.final, true)
  assert.deepEqual(board.standings.map((s) => [s.position, s.player.name]), [[1, 'luca'], [2, 'sara'], [3, 'vale']])
  // Il riepilogo del bancone e il calendario del mese.
  assert.deepEqual(board.summary, { challenges: 1, plays: 3, perfect: 1, players: 3 }, 'luca ha fatto il massimo')
  assert.deepEqual(board.days, [{ date: '2026-02-27', players: 3, mine: true }])

  // Salvata: un cambio di nome dopo la chiusura non la tocca.
  await sara.call('PATCH', `${base}/me`, { name: 'Sarina' })
  const again = (await vale.call('GET', `${base}/leaderboard?season=previous`)).body as LeaderboardDto
  assert.deepEqual(again.standings.map((s) => s.player.name), ['luca', 'sara', 'vale'])

  // Il mese nuovo riparte da zero, e chi è uscito non c'è.
  const current = (await vale.call('GET', `${base}/leaderboard`)).body as LeaderboardDto
  assert.equal(current.final, false)
  assert.equal(current.summary, null)
  assert.deepEqual(current.days, [])
  assert.deepEqual(current.standings.map((s) => [s.player.name, s.points]), [['vale', 0], ['Sarina', 0]])
})

test('una stagione finita si salva anche se nessuno apre il gruppo il mese dopo', async () => {
  // Si gioca a gennaio, nessuno apre il gruppo a febbraio, è marzo.
  const { ctx, clock, owner: vale, others: [luca], group, play } = await groupOf(['vale', 'luca'], '2026-01-10T12:00:00+01:00')
  await play(luca, 10)
  await play(vale, 1)
  clock.set('2026-03-05T12:00:00+01:00')
  const season = seasonDates('2026-01')
  const { seasons } = ctx.daos
  // Il server la salva da solo, senza che nessuno apra niente; un secondo giro non rifà nulla.
  const archive = createSeasonArchive(ctx)
  assert.equal(archive.closeAllPending(), 1)
  assert.equal(archive.closeAllPending(), 0)
  assert.deepEqual(seasons.list(group.id, season.id).map((s) => [s.position, s.player.name]), [[1, 'luca'], [2, 'vale']])
  assert.deepEqual(seasons.findSummary(group.id, season.id), { challenges: 1, plays: 2, perfect: 1, players: 2 })
  assert.equal(seasons.list(group.id, '2026-02').length, 0, 'a febbraio non ha giocato nessuno')
  // Lo storico non cambia più: luca esce, il podio di quel mese resta.
  await vale.call('DELETE', `/groups/${group.id}/members/${luca.me.id}`)
  assert.deepEqual(seasons.list(group.id, season.id).map((s) => s.player.name), ['luca', 'vale'])
  assert.equal((await luca.call('GET', '/me/profile')).body.seasonWins, 1)
})

test('aprendo il gruppo si salvano le stagioni rimaste indietro', async () => {
  const { ctx, clock, owner: vale, others: [luca], group, base, play } = await groupOf(['vale', 'luca'], '2026-01-10T12:00:00+01:00')
  await play(luca, 10)
  await play(vale, 1)
  clock.set('2026-03-05T12:00:00+01:00')
  assert.equal((await vale.call('GET', `${base}/today`)).status, 200)
  assert.equal(ctx.daos.seasons.list(group.id, '2026-01').length, 2)
  assert.equal(createSeasonArchive(ctx).closeAllPending(), 0, 'già salvata')
})

test('chi entra dopo che hanno giocato tutti gioca anche lui la sfida di oggi', async () => {
  const { user, owner: vale, others: [luca], group, base, results, play } = await groupOf(['vale', 'luca'])
  await play(vale, 10)
  await play(luca, 9)
  assert.equal(((await vale.call('GET', `${base}/today`)).body as TodayDto).closed, true)

  const sara = await user('sara')
  await sara.join(group.invite!.code)
  assert.equal((await sara.call('GET', '/groups')).body[0].myTurn, true, 'tocca anche a lei')
  const today = (await sara.call('GET', `${base}/today`)).body as TodayDto
  assert.equal(today.closed, false, 'la sfida si riapre')
  const before = (await sara.call('GET', results)).body as ChallengeResultsDto
  assert.ok(before.entries.every((e) => e.move === null), 'le mosse degli altri restano nascoste finché non gioca')
  assert.deepEqual(before.waiting.map((p) => p.name), ['sara'])
  assert.equal(((await vale.call('GET', `${base}/leaderboard`)).body as LeaderboardDto).provisional, true, 'i punti tornano provvisori')

  assert.equal((await play(sara, 5)).status, 201)
  const after = (await vale.call('GET', results)).body as ChallengeResultsDto
  assert.equal(after.closed, true, 'quando ha giocato anche lei, si richiude')
  assert.deepEqual(after.entries.map((e) => [e.player.name, e.position, e.beaten]), [['vale', 1, 2], ['luca', 2, 1], ['sara', 3, 0]])

  // Ieri resta com'era: si riapre solo la sfida di oggi.
  const ieri = await sara.call('POST', `${base}/challenges/2020-01-01/results`, { value: 5 })
  assert.equal(ieri.body.error.code, 'CHALLENGE_CLOSED')
})

test('se esce l’unico che mancava, la sfida si chiude', async () => {
  const { owner: vale, others: [luca, sara], base, play } = await groupOf(['vale', 'luca', 'sara'])
  await play(vale, 10)
  await play(luca, 9)
  assert.equal(((await vale.call('GET', `${base}/today`)).body as TodayDto).closed, false)
  await sara.call('DELETE', `${base}/members/${sara.me.id}`)
  assert.equal(((await vale.call('GET', `${base}/today`)).body as TodayDto).closed, true)
})

test('rimozione e blocco: chi è bloccato non rientra nemmeno con il vecchio invito', async () => {
  const { owner: vale, others: [luca, sara], group, base, play } = await groupOf(['vale', 'luca', 'sara'])
  const code = group.invite!.code
  await play(sara, 10)
  assert.equal((await luca.call('DELETE', `${base}/members/${sara.me.id}?blocca=1`)).status, 403, 'blocca solo chi ha creato il gruppo')
  assert.equal((await vale.call('DELETE', `${base}/members/${luca.me.id}?blocca=1`)).status, 204)
  assert.equal((await vale.call('DELETE', `${base}/members/${sara.me.id}`)).status, 204)

  assert.equal((await luca.call('GET', `/invites/${code}`)).body.error.code, 'BLOCKED')
  assert.equal((await luca.join(code)).body.error.code, 'BLOCKED')
  assert.equal((await luca.call('GET', base)).status, 404)

  const back = await sara.join(code, 'Sara')
  assert.equal(back.status, 200, 'chi è stato solo rimosso può rientrare')
  assert.deepEqual(back.body.members.map((m: { name: string }) => m.name), ['vale', 'Sara'])
  const today = (await sara.call('GET', `${base}/today`)).body as TodayDto
  assert.ok(today.mine, 'la sua partita di oggi è ancora sua')
})

test('rete persa durante l’invio: si riprova e la partita conta una volta sola', async () => {
  const { db, owner: vale, results, play } = await groupOf(['vale', 'luca'])
  assert.equal((await play(vale, 10)).status, 201) // arrivata, ma la risposta si è persa
  const retry = await play(vale, 3)
  assert.equal(retry.body.error.code, 'ALREADY_PLAYED', 'l’app capisce che era arrivata e mostra i risultati')
  const seen = (await vale.call('GET', results)).body
  assert.equal(seen.entries.length, 1)
  assert.equal(seen.entries[0].score, 10, 'vale la prima mossa, non la seconda')
  assert.equal((db.prepare('SELECT count(*) n FROM results').get() as { n: number }).n, 1)

  // L'app riprova da sola solo quando manca la rete, al massimo tre volte.
  const offline = new ApiError('OFFLINE', 'rete')
  assert.deepEqual([0, 1, 2, 3].map((n) => retryWhenOffline(n, offline)), [true, true, true, false])
  assert.equal(retryWhenOffline(0, new ApiError('ALREADY_PLAYED', '')), false)
  assert.equal(retryWhenOffline(0, new Error('altro')), false)
})
