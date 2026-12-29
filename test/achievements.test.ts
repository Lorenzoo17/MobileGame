import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DECORATIONS, MEDALS, progressOf } from '../shared/achievements.ts'
import type { GroupDto, GroupSummaryDto, ProfileDto, StallGoalsDto } from '../shared/api.ts'
import { setup } from './setup.ts'

async function groupOf(...names: string[]) {
  const s = await setup()
  return { ...s, ...(await s.groupOf(...names)) }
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

  await play(vale!, 10)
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
  const s = await setup({ at: '2026-01-01T09:00:00+01:00' })
  const { people: [vale], play } = await s.groupOf('vale')
  // Tre giorni di fila, uno saltato, poi un altro.
  for (const skip of [0, 1, 1, 2]) {
    s.clock.addDays(skip)
    assert.equal((await play(vale!, 5)).status, 201)
  }
  const profile = (await vale!.call('GET', '/me/profile')).body as ProfileDto
  assert.deepEqual([profile.streak, profile.streakNow], [3, 1], 'la più lunga e quella in corso')
  assert.equal(profile.played, 4)

  // Il giorno dopo c'è ancora tempo per giocare; saltato anche quello, la serie è finita.
  const now = async () => ((await vale!.call('GET', '/me/profile')).body as ProfileDto).streakNow
  s.clock.addDays(1)
  assert.equal(await now(), 1)
  s.clock.addDays(1)
  assert.equal(await now(), 0)
})
