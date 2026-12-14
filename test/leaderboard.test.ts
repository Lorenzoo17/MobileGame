import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays, dayIn, seasonOf, weekdayOf } from '../server/lib/season.ts'
import { rankDay, rankSeason, type ScoredResult } from '../server/services/leaderboard.ts'
import { pointsFor } from '../shared/ferry.ts'

/** Il risultato perfetto di ogni giornata qui è 10: ogni passeggero vale 10 punti. */
const result = (day: string, userId: string, score: number, tiebreak = 0): ScoredResult => ({
  groupId: 'g', userId, day, gameId: 'traghetto', score, tiebreak, move: null, createdAt: 0, points: pointsFor(score, 10),
})
const points = (results: ScoredResult[], members: string[]) =>
  Object.fromEntries(rankSeason(results, members).standings.map((s) => [s.userId, [s.position, s.points]]))

test('100 punti solo al risultato perfetto, gli altri in proporzione', () => {
  assert.deepEqual([18, 17, 9, 0].map((score) => pointsFor(score, 18)), [100, 94, 50, 0])
  assert.equal(pointsFor(0, 0), 0)
})

test('i punti non dipendono da quanti giocano né da cosa fanno gli altri', () => {
  const mine = result('2026-12-14', 'a', 7)
  assert.deepEqual(points([mine], ['a', 'b']), { a: [1, 70], b: [2, 0] })
  assert.deepEqual(points([mine, result('2026-12-14', 'b', 9)], ['a', 'b']), { b: [1, 90], a: [2, 70] })
})

test('nel giorno, a parità di passeggeri, il carburante decide il piazzamento ma non i punti', () => {
  const day = [result('2026-12-14', 'a', 6, 0), result('2026-12-14', 'b', 6, 2), result('2026-12-14', 'c', 5, 9), result('2026-12-14', 'd', 5, 9)]
  assert.deepEqual(rankDay(day).map((r) => [r.result.userId, r.position, r.result.points]), [['b', 1, 60], ['a', 2, 60], ['c', 3, 50], ['d', 3, 50]])
  assert.deepEqual(points(day, [...'abcd']), { a: [1, 60], b: [1, 60], c: [3, 50], d: [3, 50] })
})

test('contano solo i quattro giorni migliori', () => {
  const week = [0, 1, 2, 3, 4, 5].flatMap((i) => {
    const day = addDays('2026-12-14', i)
    return [result(day, 'a', 4 + i), result(day, 'b', 1)]
  })
  assert.deepEqual(points(week, ['a', 'b']), { a: [1, 60 + 70 + 80 + 90], b: [2, 40] })
})

test('chi non ha giocato sta in fondo, anche a pari punti con chi ne ha presi zero', () => {
  const { standings } = rankSeason([result('2026-12-14', 'c', 0)], ['a', 'b', 'c'])
  assert.deepEqual(standings.map((s) => [s.userId, s.daysPlayed]), [['c', 1], ['a', 0], ['b', 0]])
})

test('stagioni e fusi orari', () => {
  assert.equal(weekdayOf('2026-12-14'), 0)
  assert.deepEqual(seasonOf('2026-12-20', 'current'), { startDate: '2026-12-14', endDate: '2026-12-20' })
  assert.deepEqual(seasonOf('2027-01-01', 'previous'), { startDate: '2026-12-21', endDate: '2026-12-27' })
  const almostMidnight = Date.UTC(2026, 11, 14, 23, 30)
  assert.equal(dayIn('Europe/Rome', almostMidnight), '2026-12-15')
  assert.equal(dayIn('America/New_York', almostMidnight), '2026-12-14')
})
