import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { ChallengeDto, ChallengeResultsDto, GroupDto, TodayDto } from '../shared/api.ts'
import { allRoutes, checkRoute, type FerryMap } from '../shared/ferry.ts'
import { setup } from './setup.ts'

async function groupOf(...names: string[]) {
  const s = await setup()
  const people = []
  for (const n of names) people.push(await s.user(n))
  const [owner, ...others] = people
  const group = await s.newGroup(owner)
  for (const p of others) assert.equal((await p.join(group.invite!.code)).status, 200)
  const base = `/groups/${group.id}`
  const today = (await owner.call('GET', `${base}/today`)).body as TodayDto
  const { data: map } = (await owner.call('GET', `${base}/challenges/${today.date}`)).body as ChallengeDto<FerryMap>
  const route = allRoutes(map).find((r) => checkRoute(map, r).valid)!
  const play = (p: typeof owner) => p.call('POST', `${base}/challenges/${today.date}/results`, { route })
  return { ...s, owner, others, group, base, day: today.date, play }
}

test('il bancone: nome e colore li cambia solo chi lo gestisce', async () => {
  const { owner: vale, others: [luca], base } = await groupOf('vale', 'luca')
  assert.equal((await luca.call('PATCH', base, { name: 'Pirati' })).status, 403)
  assert.equal((await vale.call('PATCH', base, {})).status, 400, 'niente da cambiare')
  assert.equal((await vale.call('PATCH', base, { color: 'nero' })).status, 400, 'colore inventato')
  const changed = (await vale.call('PATCH', base, { name: 'Pirati', color: 'petrolio' })).body as GroupDto
  assert.deepEqual([changed.name, changed.color], ['Pirati', 'petrolio'])
  const seen = (await luca.call('GET', '/groups')).body[0]
  assert.deepEqual([seen.name, seen.color], ['Pirati', 'petrolio'], 'cambia per tutti')
})

test('passare il bancone: il nuovo gestore invita e toglie, il vecchio può uscire', async () => {
  const { owner: vale, others: [luca, sara], base } = await groupOf('vale', 'luca', 'sara')
  assert.equal((await luca.call('POST', `${base}/owner`, { userId: sara.me.id })).status, 403)
  assert.equal((await vale.call('DELETE', `${base}/members/${vale.me.id}`)).status, 403, 'prima va passato')
  assert.equal((await vale.call('POST', `${base}/owner`, { userId: '00000000-0000-4000-8000-000000000000' })).status, 404)
  const after = (await vale.call('POST', `${base}/owner`, { userId: luca.me.id })).body as GroupDto
  assert.equal(after.ownerId, luca.me.id)
  assert.equal(after.invite, null, 'il vecchio gestore non vede più il codice')
  assert.ok((await luca.call('GET', base)).body.invite, 'il nuovo sì')
  assert.equal((await vale.call('POST', `${base}/invite`)).status, 403)
  assert.equal((await vale.call('DELETE', `${base}/members/${vale.me.id}`)).status, 204)
  assert.equal((await luca.call('DELETE', `${base}/members/${sara.me.id}`)).status, 204)
})

test('bloccati: li vede solo chi gestisce il bancone, e sbloccati possono rientrare', async () => {
  const { owner: vale, others: [luca, sara], group, base } = await groupOf('vale', 'luca', 'sara')
  await vale.call('DELETE', `${base}/members/${luca.me.id}?blocca=1`)
  assert.deepEqual(((await vale.call('GET', base)).body as GroupDto).blocked.map((p) => p.name), ['luca'])
  assert.deepEqual(((await sara.call('GET', base)).body as GroupDto).blocked, [])
  assert.equal((await sara.call('DELETE', `${base}/blocked/${luca.me.id}`)).status, 403)
  const unblocked = (await vale.call('DELETE', `${base}/blocked/${luca.me.id}`)).body as GroupDto
  assert.deepEqual(unblocked.blocked, [])
  assert.equal((await luca.join(group.invite!.code)).status, 200)
  assert.equal((await vale.call('DELETE', `${base}/blocked/${luca.me.id}`)).status, 404)
})

test('reazioni: ai risultati degli altri, anche prima di giocare, una a testa', async () => {
  const { owner: vale, others: [luca, sara], base, day, play } = await groupOf('vale', 'luca', 'sara')
  const reactions = (to: string) => `${base}/challenges/${day}/reactions/${to}`
  await play(luca)
  assert.equal((await vale.call('PUT', reactions(luca.me.id), { emoji: '😮' })).status, 204, 'vale non ha ancora giocato')
  await play(vale)
  assert.equal((await vale.call('PUT', reactions(vale.me.id), { emoji: '👏' })).status, 403, 'non a se stessi')
  assert.equal((await vale.call('PUT', reactions(sara.me.id), { emoji: '👏' })).status, 404, 'sara non ha giocato')
  assert.equal((await vale.call('PUT', reactions(luca.me.id), { emoji: '💩' })).status, 400)
  assert.equal((await vale.call('PUT', reactions(luca.me.id), { emoji: '👏' })).status, 204)
  assert.equal((await vale.call('PUT', reactions(luca.me.id), { emoji: '🔥' })).status, 204, 'si cambia')
  assert.equal((await luca.call('PUT', reactions(vale.me.id), { emoji: '😂' })).status, 204)

  const seen = (await luca.call('GET', `${base}/challenges/${day}/results`)).body as ChallengeResultsDto
  const of = (id: string) => seen.entries.find((e) => e.player.id === id)!.reactions
  assert.deepEqual(of(luca.me.id), [{ emoji: '🔥', fromId: vale.me.id }])
  assert.deepEqual(of(vale.me.id), [{ emoji: '😂', fromId: luca.me.id }])

  assert.equal((await vale.call('DELETE', reactions(luca.me.id))).status, 204)
  const after = (await luca.call('GET', `${base}/challenges/${day}/results`)).body as ChallengeResultsDto
  assert.deepEqual(after.entries.find((e) => e.player.id === luca.me.id)!.reactions, [])
})
