import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { test } from 'node:test'
import { accuracyOf } from '../shared/games.ts'
import { dayPoints } from '../shared/season.ts'
import { createDaos } from '../server/dao/index.ts'
import { openDatabase } from '../server/db/database.ts'
import { gameModule } from '../server/games/registry.ts'
import { addDays } from '../server/lib/season.ts'
import { rankDay } from '../server/services/leaderboard.ts'
import { createProfileService, fillMissingBestScores } from '../server/services/profileService.ts'

/** Un gruppo di 5 con tante giornate a caso, pareggi compresi; "io" gioca quasi sempre. */
function history(days: number) {
  const db = openDatabase(':memory:')
  const daos = createDaos(db)
  const game = gameModule('traghetto')
  const people = Array.from({ length: 5 }, (_, i) => ({ id: randomUUID(), email: `p${i}@test.it` }))
  for (const p of people) {
    daos.users.insert({ id: p.id, email: p.email, avatar: { shape: 'goccia', color: 'rosa' }, createdAt: 0, onboardedAt: null })
  }
  const groupId = randomUUID()
  daos.groups.insert({ id: groupId, name: 'Prova', color: 'viola', timeZone: 'Europe/Rome', ownerId: people[0]!.id, createdAt: 0, decoration: null })
  people.forEach((p, i) => daos.groups.addMember(groupId, p.id, `p${i}`, 0))
  const data = game.generate()
  const best = game.best(data)
  const first = '2016-01-01'
  for (let d = 0; d < days; d++) {
    const day = addDays(first, d)
    // Il massimo non salvato: lo deve rimettere fillMissingBestScores.
    daos.challenges.insertOrFind({ id: randomUUID(), groupId, day, gameId: 'traghetto', rulesVersion: 1, data, bestScore: null, createdAt: 0, closedAt: null })
    for (const p of people) {
      if (p !== people[0] && Math.random() < 0.3) continue
      const score = Math.floor(Math.random() * (best + 1))
      daos.results.insert({ groupId, userId: p.id, day, gameId: 'traghetto', score, tiebreak: Math.floor(Math.random() * 2), move: null, createdAt: d })
    }
  }
  return { db, daos, me: people[0]!.id, groupId, first, best }
}

test('profilo: piazzamenti e precisioni del database uguali a quelli della classifica', () => {
  const { db, daos, me, groupId, first, best } = history(120)
  assert.equal(fillMissingBestScores(db, daos), 120)
  assert.equal(fillMissingBestScores(db, daos), 0, 'una volta sola')

  const profile = createProfileService(daos).get(me)
  const all = daos.results.listBetween(groupId, first, addDays(first, 119))
  let wins = 0
  let perfect = 0
  for (const day of new Set(all.map((r) => r.day))) {
    const ranked = rankDay(all.filter((r) => r.day === day).map((r) => ({ ...r, accuracy: accuracyOf(r.score, best) })))
    const mine = ranked.find((r) => r.result.userId === me)!
    if (mine.position === 1 && ranked.length > 1) wins++
    if (mine.result.accuracy === 100) perfect++
    const shown = profile.history.find((h) => h.date === day)
    if (shown) {
      assert.deepEqual(
        [shown.position, shown.players, shown.points, shown.accuracy, shown.decided],
        [mine.position, ranked.length, dayPoints(mine.beaten, day), mine.result.accuracy, true],
        day,
      )
    }
  }
  assert.deepEqual([profile.played, profile.wins, profile.perfect], [120, wins, perfect])
  assert.equal(profile.history.length, 30)
  assert.equal(profile.history[0]!.date, addDays(first, 119), 'dalla più recente')
})

test('profilo: dieci anni di partite si aprono in fretta', () => {
  const { db, daos, me } = history(3650)
  fillMissingBestScores(db, daos)
  const service = createProfileService(daos)
  service.get(me)
  const start = performance.now()
  const profile = service.get(me)
  const elapsed = performance.now() - start
  assert.equal(profile.played, 3650)
  assert.ok(elapsed < 500, `${Math.round(elapsed)} ms`)
  console.log(`profilo con 3650 partite: ${Math.round(elapsed)} ms`)
})
