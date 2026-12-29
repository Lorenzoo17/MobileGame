import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addDays, dayIn, seasonOf, startOfDay, weekdayOf } from '../server/lib/season.ts'
import type { Result } from '../server/models/result.ts'
import { rankDay, rankSeason } from '../server/services/leaderboard.ts'
import { accuracyOf, accuracyOfLeast, clampAccuracy } from '../shared/games.ts'
import { dayPoints, nextWeekStart, pointsOf, seasonDates, weekOf } from '../shared/season.ts'

const result = (day: string, userId: string, score: number, tiebreak = 0): Result => ({
  groupId: 'g',
  userId,
  day,
  gameId: 'prova',
  score,
  tiebreak,
  move: null,
  createdAt: 0,
  accuracy: accuracyOf(score, 10),
  forfeit: false,
  attempt: 1,
})
const points = (results: Result[], members: string[] = []) =>
  Object.fromEntries(rankSeason(results, members).standings.map((s) => [s.userId, [s.position, s.points]]))

test('precisione: le regole pronte danno 100 solo per il risultato perfetto', () => {
  assert.deepEqual(
    [18, 17, 9, 0].map((score) => accuracyOf(score, 18)),
    [100, 94, 50, 0],
  )
  assert.equal(accuracyOf(0, 0), 0)
  assert.equal(accuracyOf(249, 250), 99, 'quasi perfetto non è perfetto')
  // Meno è meglio: tempo, mosse, errori.
  assert.deepEqual(
    [5, 6, 8, 12].map((moves) => accuracyOfLeast(moves, 6)),
    [100, 100, 75, 50],
  )
  assert.equal(accuracyOfLeast(601, 600), 99)
  assert.deepEqual([NaN, Infinity, -3, 49.5, 140].map(clampAccuracy), [0, 0, 0, 50, 100])
})

test('i punti partono dalla precisione e ogni amico battuto aggiunge il 10%', () => {
  // Precisioni 60, 50, 40, 30, 10: la prima batte quattro amici, quindi 60 + 40%.
  const day = [6, 5, 4, 3, 1].map((score, i) => result('2026-12-01', 'abcde'[i], score))
  assert.deepEqual(points(day, ['f']), { a: [1, 84], b: [2, 65], c: [3, 48], d: [4, 33], e: [5, 10], f: [6, 0] })
})

test('da soli si prendono solo i punti della precisione', () => {
  assert.deepEqual(points([result('2026-12-01', 'a', 10)], ['b']), { a: [1, 100], b: [2, 0] })
  assert.deepEqual(pointsOf(77, 2, '2026-12-15'), { precision: 77, friends: 15, week: 46, total: 138 }, 'le parti fanno il totale')
})

test('a parità di punteggio decide lo spareggio; pari in tutto = nessuno batte l’altro', () => {
  const day = [
    result('2026-12-01', 'a', 6, 0),
    result('2026-12-01', 'b', 6, 2),
    result('2026-12-01', 'c', 5, 9),
    result('2026-12-01', 'd', 5, 9),
  ]
  assert.deepEqual(
    rankDay(day).map((r) => [r.result.userId, r.position, r.beaten, r.points]),
    [
      ['b', 1, 3, 78],
      ['a', 2, 2, 72],
      ['c', 3, 0, 50],
      ['d', 3, 0, 50],
    ],
  )
})

test('settimane del mese: più si va avanti più valgono, l’ultima è del boss', () => {
  assert.deepEqual(seasonDates('2026-12'), { id: '2026-12', startDate: '2026-12-01', endDate: '2026-12-31', bossStartDate: '2026-12-25' })
  assert.deepEqual(seasonDates('2027-02').bossStartDate, '2027-02-22')
  assert.deepEqual(
    ['2026-12-01', '2026-12-07', '2026-12-08', '2026-12-15', '2026-12-24', '2026-12-25', '2026-12-31'].map(weekOf),
    [1, 1, 2, 3, 3, 4, 4],
  )
  assert.deepEqual(
    ['2026-12-01', '2026-12-08', '2026-12-15', '2026-12-25'].map((d) => dayPoints(100, 1, d)),
    [110, 138, 165, 193],
  )
  assert.deepEqual(
    ['2026-12-01', '2026-12-07', '2026-12-08', '2026-12-24', '2027-02-15', '2026-12-25'].map(nextWeekStart),
    ['2026-12-08', '2026-12-08', '2026-12-15', '2026-12-25', '2027-02-22', null],
  )
})

test('la stagione somma tutte le giornate', () => {
  const month = ['2026-12-01', '2026-12-08', '2026-12-25'].flatMap((day) => [result(day, 'a', 9), result(day, 'b', 1)])
  assert.deepEqual(points(month), { a: [1, 99 + 124 + 173], b: [2, 10 + 13 + 18] })
})

test('chi non ha giocato sta in fondo, anche a pari punti con chi ne ha presi zero', () => {
  const { standings } = rankSeason([result('2026-12-01', 'c', 0)], ['a', 'b', 'c'])
  assert.deepEqual(
    standings.map((s) => [s.userId, s.daysPlayed]),
    [
      ['c', 1],
      ['a', 0],
      ['b', 0],
    ],
  )
})

test('stagioni mensili, cambio di mese e fusi orari', () => {
  assert.equal(weekdayOf('2026-12-14'), 0)
  assert.deepEqual(seasonOf('2026-12-20', 'current').startDate, '2026-12-01')
  assert.deepEqual(seasonOf('2027-01-01', 'previous'), seasonDates('2026-12'))
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  const almostMidnight = Date.UTC(2026, 11, 14, 23, 30)
  assert.equal(dayIn('Europe/Rome', almostMidnight), '2026-12-15')
  assert.equal(dayIn('America/New_York', almostMidnight), '2026-12-14')
  // La giornata finisce a mezzanotte del gruppo, anche nei giorni del cambio d'ora.
  assert.equal(startOfDay('2026-12-15', 'Europe/Rome'), Date.UTC(2026, 11, 14, 23))
  assert.equal(startOfDay('2027-03-29', 'Europe/Rome'), Date.UTC(2027, 2, 28, 22))
  assert.equal(startOfDay('2026-12-15', 'America/New_York'), Date.UTC(2026, 11, 15, 5))
})
