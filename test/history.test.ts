import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ApiError } from '../src/api/http.ts'
import { retryWhenOffline } from '../src/api/retry.ts'
import { dayIn, seasonOf } from '../server/lib/season.ts'
import type { ChallengeDto, LeaderboardDto, TodayDto } from '../shared/api.ts'
import { allRoutes, checkRoute, type FerryMap } from '../shared/ferry.ts'
import { createDaos } from '../server/dao/index.ts'
import { createSeasonArchive } from '../server/services/seasonArchive.ts'
import { previousSeasonId, seasonDates, seasonIdOf } from '../shared/season.ts'
import { setup } from './setup.ts'

/** Rotte valide dalla migliore alla peggiore. */
const ranked = (map: FerryMap) =>
  allRoutes(map)
    .map((route) => ({ route, ...checkRoute(map, route) }))
    .filter((r) => r.valid)
    .sort((a, b) => b.passengers - a.passengers)

async function groupOf(...names: string[]) {
  const s = await setup()
  const [owner, ...others] = await Promise.all(names.map((n) => s.user(n)))
  const group = await s.newGroup(owner)
  for (const p of others) assert.equal((await p.join(group.invite!.code)).status, 200)
  const base = `/groups/${group.id}`
  const today = (await owner.call('GET', `${base}/today`)).body as TodayDto
  const challenge = (await owner.call('GET', `${base}/challenges/${today.date}`)).body as ChallengeDto<FerryMap>
  const routes = ranked(challenge.data)
  const results = `${base}/challenges/${today.date}/results`
  const play = (p: typeof owner, i: number) => p.call('POST', results, { route: routes[Math.min(i, routes.length - 1)].route })
  return { ...s, owner, others, group, base, today, challenge, results, play }
}

/** Sposta tutte le partite al mese scorso, come se il mese fosse finito. */
const toLastMonth = (db: { exec: (sql: string) => void }) => {
  const day = seasonOf(dayIn('Europe/Rome', Date.now()), 'previous').startDate
  db.exec(`UPDATE challenges SET day = '${day}'; UPDATE results SET day = '${day}'`)
}

test('ogni sfida ha un suo ID e la versione delle regole', async () => {
  const { challenge, today } = await groupOf('vale')
  assert.match(challenge.id, /^[0-9a-f-]{36}$/)
  assert.equal(challenge.id, today.challengeId)
  assert.equal(challenge.rulesVersion, 1)
  assert.equal(today.season.id, today.date.slice(0, 7))
  assert.ok(today.closesAt > Date.now() && today.closesAt <= Date.now() + 86_400_000 + 3_600_000)
})

test('se il vincitore esce, il podio del mese scorso non cambia', async () => {
  const { db, owner: vale, others: [luca, sara], base, play } = await groupOf('vale', 'luca', 'sara')
  await play(luca, 0)
  await play(sara, 1)
  await play(vale, 9)
  toLastMonth(db)
  // Esce prima che qualcuno apra la classifica: la classifica finale deve comunque averlo primo.
  assert.equal((await luca.call('DELETE', `${base}/members/${luca.me.id}`)).status, 204)
  const board = (await vale.call('GET', `${base}/leaderboard?season=previous`)).body as LeaderboardDto
  assert.equal(board.final, true)
  assert.deepEqual(board.standings.map((s) => [s.position, s.player.name]), [[1, 'luca'], [2, 'sara'], [3, 'vale']])
  // Il riepilogo del bancone e il calendario del mese.
  const { perfect, ...summary } = board.summary!
  assert.deepEqual(summary, { challenges: 1, plays: 3, players: 3 })
  assert.ok(perfect >= 1, 'luca ha fatto il massimo')
  assert.deepEqual(board.days, [{ date: board.startDate, players: 3, mine: true }])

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

/** Sposta tutte le partite a due mesi fa: giocato a gennaio, nessuno apre il gruppo a febbraio, è marzo. */
const toTwoMonthsAgo = (db: { exec: (sql: string) => void }) => {
  const id = previousSeasonId(previousSeasonId(seasonIdOf(dayIn('Europe/Rome', Date.now()))))
  db.exec(`UPDATE challenges SET day = '${id}-10'; UPDATE results SET day = '${id}-10'`)
  return seasonDates(id)
}

test('una stagione finita si salva anche se nessuno apre il gruppo il mese dopo', async () => {
  const { db, owner: vale, others: [luca], play } = await groupOf('vale', 'luca')
  await play(luca, 0)
  await play(vale, 9)
  const season = toTwoMonthsAgo(db)
  const daos = createDaos(db)
  // Il server la salva da solo, senza che nessuno apra niente; un secondo giro non rifà nulla.
  const archive = createSeasonArchive(db, daos)
  assert.equal(archive.closeAllPending(), 1)
  assert.equal(archive.closeAllPending(), 0)
  const [group] = daos.groups.listAll()
  assert.deepEqual(daos.seasons.list(group!.id, season.id).map((s) => [s.position, s.player.name]), [[1, 'luca'], [2, 'vale']])
  assert.deepEqual(daos.seasons.findSummary(group!.id, season.id), { challenges: 1, plays: 2, perfect: 1, players: 2 })
  // Lo storico non cambia più: luca esce, il podio di quel mese resta.
  await vale.call('DELETE', `/groups/${group!.id}/members/${luca.me.id}`)
  assert.deepEqual(daos.seasons.list(group!.id, season.id).map((s) => s.player.name), ['luca', 'vale'])
  assert.equal((await luca.call('GET', '/me/profile')).body.seasonWins, 1)
})

test('aprendo il gruppo si salvano le stagioni rimaste indietro', async () => {
  const { db, owner: vale, others: [luca], base, play } = await groupOf('vale', 'luca')
  await play(luca, 0)
  await play(vale, 9)
  const season = toTwoMonthsAgo(db)
  assert.equal((await vale.call('GET', `${base}/today`)).status, 200)
  const [group] = createDaos(db).groups.listAll()
  assert.equal(createDaos(db).seasons.list(group!.id, season.id).length, 2)
  assert.equal(createSeasonArchive(db, createDaos(db)).closeAllPending(), 0, 'già salvata')
})

test('chi entra dopo la chiusura non riapre la sfida', async () => {
  const { user, owner: vale, others: [luca], group, base, results, play } = await groupOf('vale', 'luca')
  await play(vale, 0)
  await play(luca, 1)
  assert.equal(((await vale.call('GET', `${base}/today`)).body as TodayDto).closed, true)

  const sara = await user('sara')
  await sara.join(group.invite!.code)
  const today = (await sara.call('GET', `${base}/today`)).body as TodayDto
  assert.equal(today.closed, true, 'resta chiusa')
  assert.equal((await sara.call('GET', '/groups')).body[0].myTurn, false)
  const late = await sara.call('POST', results, { route: ['porto', 'boa'] })
  assert.equal(late.body.error.code, 'CHALLENGE_CLOSED')
  const seen = await sara.call('GET', results)
  assert.equal(seen.status, 200, 'a sfida chiusa i risultati si vedono')
  assert.equal(seen.body.closed, true)
  assert.deepEqual(seen.body.waiting, [])
  assert.equal(((await vale.call('GET', `${base}/leaderboard`)).body as LeaderboardDto).provisional, false)
})

test('se esce l’unico che mancava, la sfida si chiude', async () => {
  const { owner: vale, others: [luca, sara], base, play } = await groupOf('vale', 'luca', 'sara')
  await play(vale, 0)
  await play(luca, 1)
  assert.equal(((await vale.call('GET', `${base}/today`)).body as TodayDto).closed, false)
  await sara.call('DELETE', `${base}/members/${sara.me.id}`)
  assert.equal(((await vale.call('GET', `${base}/today`)).body as TodayDto).closed, true)
})

test('rimozione e blocco: chi è bloccato non rientra nemmeno con il vecchio invito', async () => {
  const { owner: vale, others: [luca, sara], group, base, play } = await groupOf('vale', 'luca', 'sara')
  const code = group.invite!.code
  await play(sara, 0)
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
  const { db, owner: vale, results, play } = await groupOf('vale', 'luca')
  assert.equal((await play(vale, 0)).status, 201) // arrivata, ma la risposta si è persa
  const retry = await play(vale, 1)
  assert.equal(retry.body.error.code, 'ALREADY_PLAYED', 'l’app capisce che era arrivata e mostra i risultati')
  const seen = (await vale.call('GET', results)).body
  assert.equal(seen.entries.length, 1)
  assert.equal(seen.entries[0].score, ranked(seen.data).at(0)!.passengers, 'vale la prima mossa, non la seconda')
  assert.equal((db.prepare('SELECT count(*) n FROM results').get() as { n: number }).n, 1)

  // L'app riprova da sola solo quando manca la rete, al massimo tre volte.
  const offline = new ApiError('OFFLINE', 'rete')
  assert.deepEqual([0, 1, 2, 3].map((n) => retryWhenOffline(n, offline)), [true, true, true, false])
  assert.equal(retryWhenOffline(0, new ApiError('ALREADY_PLAYED', '')), false)
  assert.equal(retryWhenOffline(0, new Error('altro')), false)
})
