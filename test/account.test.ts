import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ChallengeDto, ChallengeResultsDto, FriendProfileDto, GroupDto, ProfileDto, TodayDto } from '../shared/api.ts'
import { allRoutes, checkRoute, type FerryMap } from '../shared/ferry.ts'
import { createDaos } from '../server/dao/index.ts'
import { setup } from './setup.ts'

async function groupOf(...names: string[]) {
  const s = await setup()
  const people: Awaited<ReturnType<typeof s.user>>[] = []
  for (const n of names) people.push(await s.user(n))
  const [owner, ...others] = people
  const group = await s.newGroup(owner!)
  for (const p of others) assert.equal((await p.join(group.invite!.code)).status, 200)
  const base = `/groups/${group.id}`
  const today = (await owner!.call('GET', `${base}/today`)).body as TodayDto
  const { data: map } = (await owner!.call('GET', `${base}/challenges/${today.date}`)).body as ChallengeDto<FerryMap>
  // Dalla rotta migliore alla peggiore: il primo nome della lista vince.
  const routes = allRoutes(map)
    .map((route) => ({ route, ...checkRoute(map, route) }))
    .filter((r) => r.valid)
    .sort((a, b) => b.passengers - a.passengers)
  const play = (p: (typeof people)[number], rank: number) =>
    p.call('POST', `${base}/challenges/${today.date}/results`, { route: routes[Math.min(rank, routes.length - 1)]!.route })
  return { ...s, people, group, base, day: today.date, play, routes }
}

test('profilo: partite, vittorie a giornata chiusa, record, podi e storico', async () => {
  const { db, people: [vale, luca, sara], group, play, routes } = await groupOf('vale', 'luca', 'sara')
  await play(vale!, 0)
  await play(luca!, routes.length)
  let profile = (await vale!.call('GET', '/me/profile')).body as ProfileDto
  assert.equal(profile.played, 1)
  assert.equal(profile.wins, 0, 'la giornata è ancora aperta')
  assert.equal(profile.history[0]!.decided, false)

  await play(sara!, routes.length) // ora hanno giocato tutti: la sfida si chiude
  profile = (await vale!.call('GET', '/me/profile')).body as ProfileDto
  assert.deepEqual([profile.played, profile.wins, profile.perfect], [1, 1, 1])
  assert.deepEqual(profile.games.map((g) => [g.game.id, g.plays, g.bestScore, g.bestAccuracy]), [['traghetto', 1, routes[0]!.passengers, 100]])
  const [last] = profile.history
  assert.deepEqual([last!.groupName, last!.position, last!.players, last!.decided], ['Calcetto', 1, 3, true])
  assert.equal(last!.points, (await luca!.call('GET', `/groups/${group.id}/challenges/${last!.date}/results`)).body.entries[0].points)

  const lucaProfile = (await luca!.call('GET', '/me/profile')).body as ProfileDto
  assert.equal(lucaProfile.wins, 0)
  assert.equal(lucaProfile.history[0]!.position, 2, 'pari con sara: stessa posizione')

  createDaos(db).seasons.save(group.id, '2026-11', [
    { player: { id: luca!.me.id, name: 'luca', avatar: luca!.me.avatar }, position: 1, points: 300, daysPlayed: 20 },
    { player: { id: vale!.me.id, name: 'vale', avatar: vale!.me.avatar }, position: 2, points: 250, daysPlayed: 18 },
  ], Date.now())
  assert.deepEqual(((await luca!.call('GET', '/me/profile')).body as ProfileDto).seasonWins, 1)
  const podiums = ((await vale!.call('GET', '/me/profile')).body as ProfileDto).podiums
  assert.deepEqual(podiums.map((p) => [p.season, p.position, p.points, p.groupName]), [['2026-11', 2, 250, 'Calcetto']])
})

test('profilo di un amico: solo i gruppi in comune', async () => {
  const s = await groupOf('vale', 'luca', 'sara')
  const { people: [vale, luca, sara], base, play } = s
  await play(vale!, 0)
  await play(luca!, 1)
  // luca gioca anche in un gruppo segreto dove vale non c'è.
  const secret = await s.newGroup(luca!, 'Segreto')
  const today = (await luca!.call('GET', `/groups/${secret.id}/today`)).body as TodayDto
  const { data: map } = (await luca!.call('GET', `/groups/${secret.id}/challenges/${today.date}`)).body as ChallengeDto<FerryMap>
  const route = allRoutes(map).find((r) => checkRoute(map, r).valid)!
  assert.equal((await luca!.call('POST', `/groups/${secret.id}/challenges/${today.date}/results`, { route })).status, 201)
  assert.equal(((await luca!.call('GET', '/me/profile')).body as ProfileDto).played, 2, 'il proprio profilo li conta tutti')

  const res = await vale!.call('GET', `${base}/members/${luca!.me.id}/profile`)
  assert.equal(res.status, 200)
  const seen = res.body as FriendProfileDto
  assert.deepEqual([seen.player.name, seen.sharedGroups, seen.played], ['luca', 1, 1])
  assert.deepEqual(seen.history.map((h) => h.groupName), ['Calcetto'])
  assert.ok(!JSON.stringify(seen).includes('Segreto'), 'niente del gruppo segreto')
  assert.ok(!JSON.stringify(seen).includes('@'), 'niente email')

  // Chi esce dal gruppo non si vede più da lì, e da fuori non si vede nessuno.
  assert.equal((await vale!.call('GET', `/groups/${secret.id}/members/${luca!.me.id}/profile`)).status, 404)
  assert.equal((await vale!.call('GET', `${base}/members/${crypto.randomUUID()}/profile`)).status, 404)
  assert.equal((await sara!.call('DELETE', `${base}/members/${sara!.me.id}`)).status, 204)
  assert.equal((await vale!.call('GET', `${base}/members/${sara!.me.id}/profile`)).status, 404)
  assert.equal((await sara!.call('GET', `${base}/members/${luca!.me.id}/profile`)).status, 404)
  assert.equal((await vale!.call('GET', `${base}/members/not-a-uuid/profile`)).status, 400)
})

test('benvenuto: si vede una volta sola, su qualsiasi telefono', async () => {
  const s = await setup()
  const vale = await s.user('vale')
  assert.equal((await vale.call('GET', '/me')).body.onboarded, false)
  assert.equal((await vale.call('PUT', '/me/onboarding', undefined, 'https://altro.it')).status, 403, 'difesa CSRF')
  assert.equal((await s.phone().call('PUT', '/me/onboarding')).status, 401)
  const done = await vale.call('PUT', '/me/onboarding')
  assert.deepEqual([done.status, done.body.onboarded], [200, true])
  assert.equal((await vale.call('PUT', '/me/onboarding')).body.onboarded, true, 'ripeterlo non cambia nulla')
  assert.equal((await vale.call('GET', '/me')).body.onboarded, true)
  const row = s.db.prepare('SELECT onboarded_at FROM users WHERE email = ?').get(vale.email) as { onboarded_at: number }
  assert.ok(row.onboarded_at > 0)
})

test('assistenza: l’indirizzo si legge anche senza accesso', async () => {
  const { phone } = await setup()
  assert.deepEqual((await phone().call('GET', '/support')).body, { email: null })
})

test('eliminare l’account: niente più email né accessi, lo storico degli amici resta', async () => {
  const s = await groupOf('vale', 'luca', 'sara')
  const { people: [vale, luca, sara], group, base, day, play } = s
  await play(vale!, 0)
  await play(luca!, 1)

  assert.equal((await vale!.call('DELETE', '/me', { email: 'altra@test.it' })).status, 400)
  assert.equal((await vale!.call('DELETE', '/me', { email: vale!.email }, 'https://altro.it')).status, 403, 'difesa CSRF')
  assert.equal((await vale!.call('DELETE', '/me', { email: vale!.email.toUpperCase() })).status, 204)
  assert.equal((await vale!.call('GET', '/me')).status, 401, 'la sessione non vale più')

  // Il bancone passa a chi è nel gruppo da più tempo.
  const after = (await luca!.call('GET', base)).body as GroupDto
  assert.equal(after.ownerId, luca!.me.id)
  assert.deepEqual(after.members.map((m) => m.name), ['luca', 'sara'])
  // La giornata di oggi non cambia: vale ha battuto luca e resta in classifica, senza nome.
  const results = (await sara!.call('GET', `${base}/challenges/${day}/results`)).body as ChallengeResultsDto
  assert.deepEqual(results.entries.map((e) => [e.player.name, e.position]), [['Ex giocatore', 1], ['luca', 2]])

  // Con la stessa email si può ricominciare da zero, con un account nuovo.
  const again = await s.user('vale')
  assert.notEqual(again.me.id, vale!.me.id)
  assert.deepEqual((await again.call('GET', '/groups')).body, [])
  assert.equal((await again.join(group.invite!.code)).status, 200, 'rientra come persona nuova')
  assert.equal(((await luca!.call('GET', base)).body as GroupDto).members.length, 3)

  // Da solo nel gruppo: il gruppo sparisce con l'account.
  const ugo = await s.user('ugo')
  const solo = await s.newGroup(ugo, 'Solitario')
  assert.equal((await ugo.call('DELETE', '/me', { email: ugo.email })).status, 204)
  assert.equal(createDaos(s.db).groups.findById(solo.id), null)
  assert.equal((await sara!.call('GET', '/groups')).body.length, 1)
})
