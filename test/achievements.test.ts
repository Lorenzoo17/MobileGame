import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DECORATIONS, MEDALS, progressOf } from '../shared/achievements.ts'
import type { ChallengeDto, GroupDto, GroupSummaryDto, ProfileDto, StallGoalsDto, TodayDto } from '../shared/api.ts'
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
  const routes = allRoutes(map)
    .map((route) => ({ route, ...checkRoute(map, route) }))
    .filter((r) => r.valid)
    .sort((a, b) => b.passengers - a.passengers)
  const play = (p: (typeof people)[number], rank: number) =>
    p.call('POST', `${base}/challenges/${today.date}/results`, { route: routes[Math.min(rank, routes.length - 1)]!.route })
  return { ...s, people, group, base, play }
}

test('le soglie sono in ordine e ogni decorazione ha un suo traguardo', () => {
  assert.equal(new Set(MEDALS.map((m) => m.id)).size, MEDALS.length)
  assert.equal(new Set(DECORATIONS.map((d) => d.id)).size, DECORATIONS.length)
  assert.deepEqual(progressOf({ played: 45 }, { stat: 'played', target: 30 }), { value: 30, target: 30, done: true })
  assert.deepEqual(progressOf({ played: 12 }, { stat: 'played', target: 30 }), { value: 12, target: 30, done: false })
})

test('decorazioni: si sbloccano giocando e le sceglie solo chi gestisce il bancone', async () => {
  const { people: [vale, luca], base, play, phone, user } = await groupOf('vale', 'luca')
  const goals = () => vale!.call('GET', `${base}/goals`)
  assert.deepEqual(((await goals()).body as StallGoalsDto).stats, { together: 0, full: 0, perfect: 0, seasons: 0, plays: 0 })
  assert.equal((await vale!.call('PUT', `${base}/decoration`, { decoration: 'bandierine' })).status, 403, 'ancora bloccata')

  await play(vale!, 0)
  await play(luca!, 3)
  const { stats } = (await goals()).body as StallGoalsDto
  assert.deepEqual(stats, { together: 1, full: 1, perfect: 1, seasons: 0, plays: 2 })
  assert.deepEqual(DECORATIONS.filter((d) => progressOf(stats, d).done).map((d) => d.id), ['bandierine', 'lucine', 'stelle'])

  assert.equal((await luca!.call('PUT', `${base}/decoration`, { decoration: 'lucine' })).status, 403, 'non gestisce il bancone')
  assert.equal((await vale!.call('PUT', `${base}/decoration`, { decoration: 'oro' })).status, 403)
  assert.equal((await vale!.call('PUT', `${base}/decoration`, { decoration: 'fuochi' })).status, 400)
  assert.equal((await vale!.call('PUT', `${base}/decoration`, { decoration: 'lucine' }, 'https://altro.it')).status, 403, 'CSRF')
  const set = await vale!.call('PUT', `${base}/decoration`, { decoration: 'lucine' })
  assert.deepEqual([set.status, (set.body as GroupDto).decoration], [200, 'lucine'])
  // La vedono tutti: nella pagina del gruppo e nella lista della Home.
  assert.equal(((await luca!.call('GET', base)).body as GroupDto).decoration, 'lucine')
  assert.equal(((await luca!.call('GET', '/groups')).body as GroupSummaryDto[])[0]!.decoration, 'lucine')
  assert.equal(((await vale!.call('PUT', `${base}/decoration`, { decoration: null })).body as GroupDto).decoration, null)

  // Da fuori non si vede niente.
  const sara = await user('sara')
  assert.equal((await sara.call('GET', `${base}/goals`)).status, 404)
  assert.equal((await phone().call('GET', `${base}/goals`)).status, 401)
})

test('medaglie: la serie più lunga di giorni di fila', async () => {
  const { db, people: [vale], group, play } = await groupOf('vale')
  await play(vale!, 0)
  const daos = createDaos(db)
  // Oltre a oggi: tre giorni di fila e uno isolato, tempo fa.
  for (const day of ['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-05']) {
    daos.results.insert({ groupId: group.id, userId: vale!.me.id, day, gameId: 'traghetto', score: 1, tiebreak: 0, move: null, createdAt: 0 })
  }
  const profile = (await vale!.call('GET', '/me/profile')).body as ProfileDto
  assert.equal(profile.streak, 3)
  assert.equal(profile.played, 5)
})
