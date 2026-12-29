import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { z } from 'zod'
import { createDaos } from '../server/dao/index.ts'
import { openDatabase } from '../server/db/database.ts'
import type { GameModule } from '../server/games/types.ts'
import { ROUND_GRACE_MS } from '../server/services/rounds.ts'
import type { AttemptDto, ChallengeResultsDto, GroupSummaryDto, LeaderboardDto, StallGoalsDto, TodayDto } from '../shared/api.ts'
import { accuracyOf } from '../shared/games.ts'
import { dayPoints } from '../shared/season.ts'
import { setup, type Player } from './setup.ts'

// Due tentativi al giorno, conta il migliore; la prova una volta sola. Il gioco è finto: un turno, vale il numero mandato.

type Data = { match: number }
const LIMIT = 10_000
let born = 0
const oneShot: GameModule<Data, { value: number | null }> = {
  id: 'colpo',
  info: { id: 'colpo', name: 'Un colpo solo', tagline: 'Un numero.', duration: '10 secondi', rules: ['Un numero.'] },
  rulesVersion: 1,
  // Ogni partita nasce diversa: si riconosce dal suo numero.
  generate: () => ({ match: ++born }),
  moveSchema: z.strictObject({ value: z.number().int().min(0).max(10).nullable() }),
  evaluate: (_data, { value }) => ({ score: value ?? 0, tiebreak: 0 }),
  accuracy: (_data, { score }) => accuracyOf(score, 10),
  invalidMoveMessage: 'No.',
  sampleMoves: () => [{ value: 10 }, { value: 5 }, { value: 0 }],
  rounds: {
    limitsMs: () => [LIMIT],
    view: (data) => data,
    roundSchema: z.number().int().min(0).max(10).nullable(),
    acceptRound: () => true,
    assemble: ([value]: (number | null)[]) => ({ value: value ?? null }),
    split: ({ value }) => [value],
  },
}

async function start(at = '2026-03-10T09:00:00+01:00') {
  const s = await setup({ games: [oneShot], at })
  const g = await s.groupOf('vale', 'luca')
  const { date } = await g.today()
  const path = `${g.base}/challenges/${date}`
  const begin = async (p: Player, number?: number) => (await p.call('POST', `${path}/attempt/next`, { number })).body as AttemptDto
  const play = async (p: Player, number: number, value: number) => {
    await begin(p, number)
    return (await p.call('POST', `${path}/attempt/move`, { move: value })).body as AttemptDto
  }
  const results = async (p: Player) => (await p.call('GET', `${path}/results`)).body as ChallengeResultsDto
  const today = async (p: Player) => (await p.call('GET', `${g.base}/today`)).body as TodayDto
  return { s, ...g, vale: g.owner, luca: g.others[0]!, date, path, begin, play, results, today }
}

test('due tentativi: conta il migliore, il terzo non esiste', async () => {
  const { vale, begin, play, results, today, date, path } = await start()
  assert.deepEqual((await today(vale)).attempts, { max: 2, left: 2, open: false, done: [] })

  const first = await play(vale, 1, 7)
  assert.deepEqual([first.finished, first.number, first.left], [true, 1, 1])
  // Una richiesta ripetuta, o di un'app vecchia che non manda il numero, non consuma il secondo.
  for (const number of [1, undefined]) assert.equal((await begin(vale, number)).finished, true)
  assert.equal((await today(vale)).attempts.left, 1)

  const second = await begin(vale, 2)
  assert.deepEqual([second.number, second.left, second.finished], [2, 0, false])
  assert.notDeepEqual(second.current!.view, first.done[0]!.view, 'la seconda è una partita nuova')
  assert.deepEqual([(await today(vale)).attempts.open, (await today(vale)).mine!.accuracy], [true, 70], 'intanto vale la prima')
  await vale.call('POST', `${path}/attempt/move`, { move: 4 })

  const now = await today(vale)
  assert.deepEqual(now.mine, { score: 7, accuracy: 70, points: dayPoints(70, 0, date), forfeit: false }, 'fare peggio non toglie niente')
  assert.deepEqual(now.attempts, {
    max: 2,
    left: 0,
    open: false,
    done: [
      { number: 1, score: 7, accuracy: 70, forfeit: false },
      { number: 2, score: 4, accuracy: 40, forfeit: false },
    ],
  })
  assert.equal((await vale.call('POST', `${path}/attempt/next`, { number: 3 })).status, 400)
  assert.equal((await begin(vale, 2)).finished, true, 'finiti i tentativi non ricomincia niente')
  assert.deepEqual(
    (await results(vale)).entries.map((e) => [e.score, e.attempt]),
    [[7, 1]],
  )
})

test('due tentativi: chi migliora sale, e la seconda partita è la stessa per tutti', async () => {
  const { vale, luca, play, results, today } = await start()
  const a = await play(vale, 1, 3)
  const b = await play(luca, 1, 5)
  assert.deepEqual(a.done[0]!.view, b.done[0]!.view)
  const c = await play(vale, 2, 9)

  // Luca ha giocato solo la prima: la mossa di Vale nella seconda resta nascosta, e anche la partita.
  const peek = await results(luca)
  assert.deepEqual(
    peek.entries.map((e) => [e.player.name, e.score, e.attempt, e.move]),
    [
      ['vale', 9, 2, null],
      ['luca', 5, 1, { value: 5 }],
    ],
  )
  assert.equal(peek.second, null)
  assert.equal(peek.closed, false)

  const d = await play(luca, 2, 1)
  assert.deepEqual(c.done[0]!.view, d.done[0]!.view)
  const seen = await results(luca)
  assert.deepEqual([seen.closed, seen.second!.data, seen.entries[0]!.move], [true, c.done[0]!.view, { value: 9 }])
  assert.equal((await today(luca)).closed, true, 'nessuno ha più tentativi')
})

test('due tentativi: chi abbandona il primo può rifarsi, e il secondo perso non toglie il primo', async () => {
  const { s, vale, luca, begin, play, today } = await start()
  await begin(vale, 1)
  s.clock.advance(LIMIT + ROUND_GRACE_MS + 1)
  const lost = await today(vale)
  assert.deepEqual([lost.mine!.forfeit, lost.mine!.points, lost.attempts.left], [true, 0, 1])
  await play(vale, 2, 6)
  assert.deepEqual([(await today(vale)).mine!.accuracy, (await today(vale)).mine!.forfeit], [60, false])

  await play(luca, 1, 8)
  await begin(luca, 2)
  s.clock.advance(LIMIT + ROUND_GRACE_MS + 1)
  const after = await today(luca)
  assert.deepEqual([after.mine!.accuracy, after.mine!.forfeit, after.closed], [80, false, true])
})

test('la giornata piena conta quando hanno giocato tutti una volta', async () => {
  const { vale, luca, base, play } = await start()
  const full = async () => ((await vale.call('GET', `${base}/goals`)).body as StallGoalsDto).stats.full
  await play(vale, 1, 3)
  assert.equal(await full(), 0)
  await play(luca, 1, 3)
  assert.equal(await full(), 1)
})

test('la prova: una sola al giorno, in ogni gruppo', async () => {
  const { s, vale, luca, base, today } = await start()
  assert.equal((await today(vale)).practice, true)
  assert.equal((await vale.call('POST', `${base}/practice`, {})).status, 204)
  assert.equal((await today(vale)).practice, false)
  const again = await vale.call('POST', `${base}/practice`, {})
  assert.deepEqual([again.status, again.body.error.code], [409, 'PRACTICE_USED'])
  assert.equal((await today(luca)).practice, true, 'ognuno ha la sua')
  const other = await s.newGroup(vale, 'Altro')
  assert.equal((await vale.call('POST', `/groups/${other.id}/practice`, {})).status, 204)
  const stranger = await s.user('intruso')
  assert.equal((await stranger.call('POST', `${base}/practice`, {})).status, 404)
  s.clock.addDays(1)
  assert.equal((await today(vale)).practice, true, 'domani ce n’è un’altra')
})

test('gettoni del mese e andamento arrivano dal server', async () => {
  const { s, vale, luca, base, date, today, play } = await start()
  await play(vale, 1, 5)
  await play(luca, 1, 10)
  s.clock.addDays(1)
  const next = `${base}/challenges/2026-03-11/attempt`
  await vale.call('POST', `${next}/next`, { number: 1 })
  await vale.call('POST', `${next}/move`, { move: 10 })

  const mine = dayPoints(50, 0, date) + dayPoints(100, 0, '2026-03-11')
  const now = await today(vale)
  assert.deepEqual(now.month, { points: mine, position: 1, played: 2, lastDay: '2026-03-11' })
  assert.deepEqual((await today(luca)).month, { points: dayPoints(100, 1, date), position: 2, played: 1, lastDay: date })
  const [home] = (await luca.call('GET', '/groups')).body as GroupSummaryDto[]
  assert.deepEqual([home!.gameName, home!.points, home!.position], ['Un colpo solo', dayPoints(100, 1, date), 2])

  const board = (await vale.call('GET', `${base}/leaderboard`)).body as LeaderboardDto
  assert.deepEqual(
    board.trend.map((d) => [d.date, d.plays.length]),
    [
      ['2026-03-10', 2],
      ['2026-03-11', 1],
    ],
  )
  for (const { player, points } of board.standings) {
    const sum = board.trend
      .flatMap((d) => d.plays)
      .filter((p) => p.playerId === player.id)
      .reduce((n, p) => n + p.points, 0)
    assert.equal(sum, points, 'la somma dei giorni è il totale in classifica')
  }
})

test('le partite di prima della versione 15 restano, come primo tentativo', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tocca-'))
  const path = join(dir, 'app.db')
  try {
    const db = openDatabase(path)
    const daos = createDaos(db)
    for (const id of ['a', 'b']) {
      daos.users.insert({ id, email: `${id}@test.it`, avatar: { shape: 'tondo', color: 'sole' }, createdAt: 0, onboardedAt: null })
    }
    daos.groups.insert({ id: 'g', name: 'G', color: 'viola', timeZone: 'Europe/Rome', ownerId: 'a', createdAt: 0, decoration: null })
    // Si torna alla forma di prima, con una partita finita e una in corso.
    db.exec(`
      DROP TABLE practices; DROP TABLE attempts;
      ALTER TABLE results DROP COLUMN attempt;
      ALTER TABLE challenges DROP COLUMN full_at; ALTER TABLE challenges DROP COLUMN second_best; ALTER TABLE challenges DROP COLUMN second_data;
      CREATE TABLE attempts (group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        day TEXT NOT NULL, rounds TEXT NOT NULL DEFAULT '[]', created_at INTEGER NOT NULL, PRIMARY KEY (group_id, day, user_id)) STRICT, WITHOUT ROWID;
      PRAGMA user_version = 14;
      INSERT INTO attempts VALUES ('g', 'a', '2026-03-10', '[]', 5), ('g', 'b', '2026-03-10', '[]', 6);
      INSERT INTO results (group_id, user_id, day, game_id, score, accuracy, created_at) VALUES ('g', 'a', '2026-03-10', 'x', 7, 70, 9);`)
    db.close()
    const after = openDatabase(path)
    const rows = after.prepare('SELECT user_id, number, finished_at, score, accuracy FROM attempts ORDER BY user_id').all()
    assert.deepEqual(
      rows.map((r) => Object.values(r)),
      [
        ['a', 1, 9, 7, 70],
        ['b', 1, null, null, null],
      ],
    )
    assert.equal((after.prepare('SELECT attempt FROM results').get() as { attempt: number }).attempt, 1)
    after.close()
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})
