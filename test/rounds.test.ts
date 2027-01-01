import assert from 'node:assert/strict'
import { test } from 'node:test'
import { z } from 'zod'
import type { GameModule } from '../server/games/types.ts'
import { createRounds, ROUND_GRACE_MS } from '../server/services/rounds.ts'
import type { AttemptDto, ChallengeResultsDto, ProfileDto, TodayDto } from '../shared/api.ts'
import { accuracyOf } from '../shared/games.ts'
import { dayPoints } from '../shared/season.ts'
import { setup, type Player } from './setup.ts'
import { testGame } from './testGame.ts'

type Data = { targets: number[] }
type Move = { values: (number | null)[] }
const LIMITS = [10_000, 8_000, 6_000]

/**
 * Un gioco a tempo finto e prevedibile: tre turni, in ognuno si indovina un numero (3, 5, 7).
 * Il punteggio è quanti se ne indovinano; l'8 è una mossa non valida.
 */
const timedGame: GameModule<Data, Move> = {
  id: 'tempo',
  info: {
    id: 'tempo',
    name: 'Gioco a tempo',
    tagline: 'Indovina in fretta.',
    duration: '20 secondi',
    rules: ['Indovina il numero.'],
    points: 'Il numero.',
  },
  rulesVersion: 1,
  generate: () => ({ targets: [3, 5, 7] }),
  moveSchema: z.strictObject({ values: z.array(z.number().int().min(0).max(9).nullable()).length(3) }),
  evaluate: (data, { values }) =>
    values.includes(8) ? null : { score: values.filter((v, i) => v === data.targets[i]).length, tiebreak: 0 },
  best: () => 3,
  accuracy: (_data, { score }) => accuracyOf(score, 3),
  invalidMoveMessage: 'L’8 non vale.',
  sampleMoves: (data) => [{ values: data.targets }, { values: [3, null, 1] }, { values: [null, null, null] }],
  rounds: {
    limitsMs: () => LIMITS,
    view: (data, round) => ({ round, hint: data.targets[round]! * 10 }),
    roundSchema: z.number().int().min(0).max(9).nullable(),
    acceptRound: (_data, _round, value: number) => value !== 8,
    assemble: (values: (number | null)[]) => ({ values }),
    split: ({ values }) => values,
  },
}

async function start() {
  const s = await setup({ games: [timedGame], at: '2026-03-10T09:00:00+01:00' })
  const g = await s.groupOf('vale', 'luca', 'sara')
  const { date } = await g.today()
  const attempt = `${g.base}/challenges/${date}/attempt`
  const next = async (p: Player) => (await p.call('POST', `${attempt}/next`, {})).body as AttemptDto
  const move = async (p: Player, value: unknown) => p.call('POST', `${attempt}/move`, { move: value })
  const state = async (p: Player) => (await p.call('GET', attempt)).body as AttemptDto
  const results = async (p: Player, day = date) => (await p.call('GET', `${g.base}/challenges/${day}/results`)).body as ChallengeResultsDto
  return { s, ...g, date, next, move, state, results }
}

test('a tempo: un turno alla volta, e ricaricando si riprende con il tempo che resta', async () => {
  const { s, owner: vale, next, move, state, base, date } = await start()
  assert.equal((await vale.call('GET', `${base}/challenges/${date}`)).body.data, null, 'niente dati prima di cominciare')
  assert.deepEqual(await state(vale), { number: 1, left: 2, total: 3, done: [], current: null, finished: false, forfeit: false })

  const first = await next(vale)
  assert.deepEqual(first.current?.view, { round: 0, hint: 30 })
  assert.equal(JSON.stringify(first).includes('50'), false, 'il turno dopo non si vede')
  s.clock.advance(4_000)
  const again = await state(vale)
  assert.ok(again.current!.remainingMs <= 6_000 && again.current!.remainingMs > 5_900, `resta il suo tempo: ${again.current!.remainingMs}`)
  assert.equal((await next(vale)).current!.remainingMs <= 6_000, true, 'premere di nuovo non fa ripartire il tempo')

  assert.equal((await move(vale, 8)).body.error.code, 'INVALID_MOVE')
  assert.equal((await move(vale, 'tre')).status, 400)
  const done = (await move(vale, 3)).body as AttemptDto
  assert.deepEqual([done.done, done.current], [[{ view: { round: 0, hint: 30 }, move: 3 }], null])
  assert.deepEqual((await move(vale, 9)).body.done, done.done, 'un turno finito non si rifà')
  assert.deepEqual((await next(vale)).current?.view, { round: 1, hint: 50 })
})

test('a tempo: allo zero la mossa può arrivare con un attimo di ritardo, anche vuota, e la partita continua', async () => {
  const {
    s,
    owner: vale,
    others: [luca],
    next,
    move,
    results,
    group,
  } = await start()
  assert.equal((await s.submit(luca!, group.id, { values: [3, 5, 7] })).body.error.code, 'TIMED_GAME', 'niente mossa intera')
  await next(vale)
  s.clock.advance(LIMITS[0]! + ROUND_GRACE_MS - 100)
  assert.equal(((await move(vale, null)).body as AttemptDto).done[0]!.move, null, 'tempo finito senza mossa')
  await next(vale)
  await move(vale, 5)
  await next(vale)
  const end = (await move(vale, 7)).body as AttemptDto
  assert.deepEqual([end.finished, end.forfeit], [true, false])
  const mine = (await results(vale)).entries[0]!
  assert.deepEqual([mine.score, mine.forfeit, mine.move], [2, false, { values: [null, 5, 7] }])
})

test('a tempo: chi esce durante un turno perde la sfida, vale zero punti e gli altri lo battono', async () => {
  const {
    s,
    owner: vale,
    others: [luca, sara],
    next,
    move,
    state,
    results,
    group,
  } = await start()
  await s.playRounds(vale, group.id, [null, null, null])
  await next(luca!)
  await move(luca!, 3)
  await next(luca!)
  s.clock.advance(LIMITS[1]! + ROUND_GRACE_MS + 1)
  const late = (await move(luca!, 5)).body as AttemptDto
  assert.deepEqual([late.finished, late.forfeit, late.current], [true, true, null], 'troppo tardi: è uscito')

  // Sara comincia ed esce: nessuno apre il gruppo, ci pensa il controllo periodico del server.
  await next(sara!)
  s.clock.advance(LIMITS[0]! + ROUND_GRACE_MS + 1)
  createRounds(s.ctx).settleAll()
  assert.equal((await state(sara!)).forfeit, true)

  const day = await results(vale)
  const byName = Object.fromEntries(day.entries.map((e) => [e.player.name, e]))
  assert.deepEqual(
    ['vale', 'luca', 'sara'].map((n) => [n, byName[n]!.position, byName[n]!.points, byName[n]!.forfeit, byName[n]!.accuracy]),
    [
      ['vale', 1, dayPoints(2, day.date), false, 0],
      ['luca', 2, 0, true, 0],
      ['sara', 2, 0, true, 0],
    ],
    'chi abbandona sta in fondo e non batte nessuno; vale, con zero numeri indovinati, li batte tutti e due',
  )
  assert.deepEqual(byName.luca!.move, { values: [3, null, null] }, 'resta quello che aveva fatto')
  assert.equal(day.closed, false, 'hanno giocato tutti, ma resta un tentativo')
  const lucaToday = (await luca!.call('GET', `/groups/${group.id}/today`)).body as TodayDto
  assert.deepEqual(lucaToday.mine, { score: 0, points: 0, forfeit: true })
  const history = ((await luca!.call('GET', '/me/profile')).body as ProfileDto).history[0]!
  assert.deepEqual([history.points, history.forfeit, history.position], [0, true, 2])
})

test('a tempo: chi si ferma fra un turno e l’altro può tornare, ma a fine giornata la sfida è persa', async () => {
  const {
    s,
    owner: vale,
    others: [luca],
    next,
    move,
    results,
    date,
    base,
  } = await start()
  await next(luca!)
  await move(luca!, 3)
  s.clock.advance(3 * 60 * 60 * 1000)
  assert.equal((await results(vale)).entries.length, 0, 'fermo fra due turni: la partita è ancora aperta')
  assert.deepEqual((await next(luca!)).current?.view, { round: 1, hint: 50 }, 'e si riprende')
  await move(luca!, 5)
  s.clock.addDays(1)
  const yesterday = await results(vale, date)
  assert.deepEqual(
    yesterday.entries.map((e) => [e.player.name, e.forfeit, e.points]),
    [['luca', true, 0]],
  )
  const lateStart = await luca!.call('POST', `${base}/challenges/${date}/attempt/next`, {})
  assert.equal(lateStart.body.error.code, 'CHALLENGE_CLOSED', 'ieri è finito')
})

test('a tempo: una sfida già iniziata non cambia gioco, anche se cambia il gioco del giorno', async () => {
  let newest = 'tempo'
  const s = await setup({ games: [timedGame, testGame], schedule: () => newest })
  const { owner: vale, base, today } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  await vale.call('POST', `${base}/challenges/${date}/attempt/next`, {})
  newest = 'prova'
  assert.equal((await today()).game.id, 'tempo', 'qualcuno sta giocando: resta com’era')
})
