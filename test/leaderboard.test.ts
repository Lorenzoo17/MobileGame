import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays, dayIn, seasonOf, weekdayOf } from '../server/lib/season.ts'
import type { Result } from '../server/models/result.ts'
import { rankSeason } from '../server/services/leaderboard.ts'

const result = (day: string, userId: string, score: number, tiebreak = 0): Result => ({
  groupId: 'g', userId, day, gameId: 'traghetto', score, tiebreak, move: null, createdAt: 0,
})
const points = (results: Result[], members: string[]) =>
  Object.fromEntries(rankSeason(results, members).standings.map((s) => [s.userId, [s.position, s.points]]))

test('l’ultimo prende comunque punti, chi non gioca no', () => {
  const day = [6, 5, 4, 3, 1].map((score, i) => result('2026-12-14', 'abcde'[i], score))
  assert.deepEqual(points(day, [...'abcdef']), { a: [1, 100], b: [2, 80], c: [3, 60], d: [4, 40], e: [5, 20], f: [6, 0] })
})

test('a parità di punteggio decide lo spareggio, che non supera mai il punteggio', () => {
  const day = [result('2026-12-14', 'a', 6, 0), result('2026-12-14', 'b', 6, 2), result('2026-12-14', 'c', 5, 9), result('2026-12-14', 'd', 5, 9)]
  assert.deepEqual(points(day, [...'abcd']), { b: [1, 100], a: [2, 75], c: [3, 50], d: [3, 50] })
})

test('pari merito condividono posizione e punti', () => {
  const day = [result('2026-12-14', 'a', 6), result('2026-12-14', 'b', 6), result('2026-12-14', 'c', 1)]
  assert.deepEqual(points(day, ['a', 'b', 'c']), { a: [1, 100], b: [1, 100], c: [3, 33] })
})

test('da soli è allenamento: zero punti', () => {
  assert.deepEqual(points([result('2026-12-14', 'a', 6)], ['a', 'b']), { a: [1, 0], b: [1, 0] })
})

test('contano solo i quattro giorni migliori', () => {
  const week = [0, 1, 2, 3, 4, 5].flatMap((i) => {
    const day = addDays('2026-12-14', i)
    return [result(day, 'a', 6), result(day, 'b', 1)]
  })
  assert.deepEqual(points(week, ['a', 'b']), { a: [1, 400], b: [2, 200] })
})

test('chi non ha giocato sta in fondo, anche a pari punti con l’unico che ha giocato', () => {
  const { standings } = rankSeason([result('2026-12-14', 'c', 1)], ['a', 'b', 'c'])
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
