import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ChallengeResultsDto, FriendProfileDto, GroupDto, ProfileDto } from '../shared/api.ts'
import { createDaos } from '../server/dao/index.ts'
import { setup } from './setup.ts'

async function groupOf(...names: string[]) {
  const s = await setup()
  const g = await s.groupOf(...names)
  return { ...s, ...g, day: (await g.today()).date }
}

test('profilo: partite, vittorie a giornata chiusa, record, podi e storico', async () => {
  const { db, people: [vale, luca, sara], group, play } = await groupOf('vale', 'luca', 'sara')
  await play(vale!, 10)
  await play(luca!, 4)
  let profile = (await vale!.call('GET', '/me/profile')).body as ProfileDto
  assert.equal(profile.played, 1)
  assert.equal(profile.wins, 0, 'la giornata è ancora aperta')
  assert.equal(profile.history[0]!.decided, false)

  await play(sara!, 4) // ora hanno giocato tutti: la sfida si chiude
  profile = (await vale!.call('GET', '/me/profile')).body as ProfileDto
  assert.deepEqual([profile.played, profile.wins, profile.perfect], [1, 1, 1])
  assert.deepEqual(profile.games.map((g) => [g.game.id, g.plays, g.bestScore, g.bestAccuracy]), [['prova', 1, 10, 100]])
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
  await play(vale!, 10)
  await play(luca!, 9)
  // luca gioca anche in un gruppo segreto dove vale non c'è.
  const secret = await s.newGroup(luca!, 'Segreto')
  assert.equal((await s.submit(luca!, secret.id, { value: 5 })).status, 201)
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
  await play(vale!, 10)
  await play(luca!, 9)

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
