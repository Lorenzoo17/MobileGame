import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { createContext } from '../server/context.ts'
import { openDatabase } from '../server/db/database.ts'
import { createGameRegistry } from '../server/games/registry.ts'
import { addDays } from '../server/lib/season.ts'
import { fillMissing } from '../server/services/backfill.ts'
import { rankDay } from '../server/services/leaderboard.ts'
import { createProfileService } from '../server/services/profileService.ts'
import { dayPoints } from '../shared/season.ts'
import type { ProfileDto } from '../shared/api.ts'
import { setup } from './setup.ts'
import { TEST_MAX, testGame } from './testGame.ts'

/**
 * Un gruppo di 5 con tante giornate a caso del gioco di prova, pareggi compresi; "io" gioca quasi sempre.
 * Come le partite giocate prima delle migrazioni 010 e 013: senza massimo né precisione salvati.
 */
function history(days: number) {
  const db = openDatabase(':memory:')
  const ctx = createContext(db, { games: createGameRegistry([testGame]) })
  const { daos } = ctx
  const people = Array.from({ length: 5 }, (_, i) => ({ id: randomUUID(), email: `p${i}@test.it` }))
  for (const p of people) {
    daos.users.insert({ id: p.id, email: p.email, avatar: { shape: 'goccia', color: 'rosa' }, createdAt: 0, onboardedAt: null })
  }
  const groupId = randomUUID()
  daos.groups.insert({
    id: groupId,
    name: 'Prova',
    color: 'viola',
    timeZone: 'Europe/Rome',
    ownerId: people[0]!.id,
    createdAt: 0,
    decoration: null,
  })
  people.forEach((p, i) => daos.groups.addMember(groupId, p.id, `p${i}`, 0))
  const first = '2016-01-01'
  let plays = 0
  for (let d = 0; d < days; d++) {
    const day = addDays(first, d)
    daos.challenges.insertOrFind({
      id: randomUUID(),
      groupId,
      day,
      gameId: 'prova',
      rulesVersion: 1,
      data: testGame.generate(),
      bestScore: null,
      second: null,
      createdAt: 0,
      closedAt: null,
    })
    for (const p of people) {
      if (p !== people[0] && Math.random() < 0.3) continue
      const value = Math.floor(Math.random() * (TEST_MAX + 1))
      daos.results.insert({
        groupId,
        userId: p.id,
        day,
        gameId: 'prova',
        score: value,
        tiebreak: Math.floor(Math.random() * 2),
        accuracy: 0,
        forfeit: false,
        attempt: 1,
        move: { value },
        createdAt: d,
      })
      plays++
    }
  }
  db.exec('UPDATE results SET accuracy = NULL')
  return { ctx, daos, me: people[0]!.id, groupId, first, days, plays }
}

test('all’avvio le partite vecchie ricevono massimo e precisione dal loro gioco', () => {
  const { ctx, daos, groupId, first, days, plays } = history(20)
  assert.equal(fillMissing(ctx), days + plays)
  assert.equal(fillMissing(ctx), 0, 'una volta sola')
  assert.ok(daos.challenges.listBetween(groupId, first, addDays(first, days)).every((c) => c.bestScore === TEST_MAX))
  for (const r of daos.results.listBetween(groupId, first, addDays(first, days))) assert.equal(r.accuracy, r.score * 10)
})

test('profilo: piazzamenti e precisioni del database uguali a quelli della classifica', () => {
  const { ctx, daos, me, groupId, first } = history(120)
  fillMissing(ctx)
  const profile = createProfileService(ctx).get(me)
  const all = daos.results.listBetween(groupId, first, addDays(first, 119))
  let wins = 0
  let perfect = 0
  for (const day of new Set(all.map((r) => r.day))) {
    const ranked = rankDay(all.filter((r) => r.day === day))
    const mine = ranked.find((r) => r.result.userId === me)!
    if (mine.position === 1 && ranked.length > 1) wins++
    if (mine.result.accuracy === 100) perfect++
    const shown = profile.history.find((h) => h.date === day)
    if (shown) {
      assert.deepEqual(
        [shown.position, shown.players, shown.points, shown.accuracy, shown.decided],
        [mine.position, ranked.length, dayPoints(mine.result.accuracy, mine.beaten, day), mine.result.accuracy, true],
        day,
      )
    }
  }
  assert.deepEqual([profile.played, profile.wins, profile.perfect], [120, wins, perfect])
  assert.equal(profile.history.length, 30)
  assert.equal(profile.history[0]!.date, addDays(first, 119), 'dalla più recente')
})

test('profilo: dieci anni di partite si aprono in fretta', () => {
  const { ctx, me } = history(3650)
  fillMissing(ctx)
  const service = createProfileService(ctx)
  service.get(me)
  const start = performance.now()
  const profile = service.get(me)
  const elapsed = performance.now() - start
  assert.equal(profile.played, 3650)
  assert.ok(elapsed < 500, `${Math.round(elapsed)} ms`)
  console.log(`profilo con 3650 partite: ${Math.round(elapsed)} ms`)
})

test('un gioco tolto dal catalogo: le partite restano nello storico e nei punti, il record no', async () => {
  const s = await setup()
  const { people, group, base, today } = await s.groupOf('vale', 'luca')
  const vale = people[0]!
  const { date } = await today()
  await s.submit(vale, group.id, { value: 7 })
  s.clock.addDays(1)
  for (const table of ['challenges', 'results']) s.ctx.db.prepare(`UPDATE ${table} SET game_id = 'fetta'`).run()

  const results = await vale.call('GET', `${base}/challenges/${date}/results`)
  assert.deepEqual([results.status, results.body.game.name, results.body.entries[0].accuracy], [200, 'La fetta perfetta', 70])
  assert.equal((await vale.call('GET', `${base}/challenges/${date}`)).body.game.id, 'fetta')
  assert.equal((await vale.call('GET', `${base}/today`)).status, 200)
  const profile = (await vale.call('GET', '/me/profile')).body as ProfileDto
  assert.deepEqual([profile.played, profile.games, profile.history[0]!.game.name], [1, [], 'La fetta perfetta'])
})
