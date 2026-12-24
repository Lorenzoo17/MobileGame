import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ticketGame } from '../server/games/ticket.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableTickets,
  advance,
  coinsOf,
  countTickets,
  generateTicketData,
  hitsOf,
  LEVELS,
  longest,
  LOOK_MS,
  NEXT_MS,
  opening,
  PAUSE_MS,
  pick,
  planOf,
  playTickets,
  possible,
  replay,
  START_MS,
  SYMBOLS,
  TICKET_LIMIT_MS,
  ticketAccuracy,
  ticketMoveSchema,
  TRIES,
  type Pick,
  type TicketData,
  type TicketLevel,
} from '../shared/ticket.ts'
import { setup } from './setup.ts'

/** Numeri a caso ma sempre gli stessi: le prove non cambiano da una volta all'altra. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const DAYS = Array.from({ length: 40 }, (_, i) => generateTicketData(seeded(i)))

/** I quattro biglietti dell'esempio: vince il primo. */
const plain: TicketLevel = {
  tickets: [
    [0, 1, 2, 3],
    [1, 3, 2, 0],
    [0, 3, 1, 2],
    [2, 1, 0, 3],
    [3, 2, 1, 0],
  ],
  secret: 0,
  limitMs: 20_000,
}
const simple: TicketData = { levels: [plain, plain] }
const run = (...picks: Pick[]) => replay(simple, { picks })
/** Prova questi biglietti uno dopo l'altro, appena si può. */
const tries = (from: number, ...tickets: number[]): Pick[] => tickets.map((one, i) => [from + i * PAUSE_MS, one])

test('i biglietti sono tutti diversi, con le stesse figure in un altro ordine', () => {
  for (const { levels } of [...DAYS, ...[0, 0.5, 0.999].map((x) => generateTicketData(() => x))]) {
    assert.equal(levels.length, LEVELS)
    for (const [n, { tickets, secret, limitMs }] of levels.entries()) {
      const plan = planOf(n)
      assert.deepEqual([tickets.length, limitMs], [plan.tickets, plan.limitMs])
      assert.equal(new Set(tickets.map(String)).size, tickets.length)
      const figures = [...tickets[0]!].sort()
      assert.ok(figures.length === plan.figures && new Set(figures).size === figures.length && figures.every((f) => f >= 0 && f < SYMBOLS))
      for (const ticket of tickets) assert.deepEqual([...ticket].sort(), figures)
      assert.ok(tickets[secret])
    }
  }
})

test('non conta la fortuna: con l’indizio, chi ragiona bene vince sempre, con una prova di scorta', () => {
  assert.equal(new Set(DAYS.map((data) => data.levels[0]!.secret)).size, planOf(0).tickets, 'il vincente cambia posto')
  for (const { levels } of DAYS) {
    for (const [n, level] of levels.entries()) {
      const clue = level.clue!
      assert.ok(clue !== level.secret && hitsOf(level.tickets[clue]!, level.tickets[level.secret]!) >= 2, 'l’indizio dice qualcosa')
      const left = possible(level, clue)
      assert.ok(left.includes(level.secret) && left.length >= 2 && left.length <= 6, `livello ${n + 1}: ne restano ${left.length}`)
      assert.ok(longest(level, left) <= TRIES - 1, `livello ${n + 1}: può servire la prova di scorta`)
    }
  }
})

test('l’indizio è già provato, ma non toglie una prova', () => {
  const helped: TicketData = { levels: [{ ...plain, clue: 3 }, plain] }
  const start = opening(helped)
  assert.deepEqual(start.tried, [{ ticket: 3, hits: 2 }])
  assert.equal(pick(helped, start, [START_MS, 3]), null, 'non si può riprovare')
  assert.equal(pick(helped, start, [START_MS, 0])!.won[0]!.tries, 1)
  const three = tries(START_MS, 1, 2, 4).reduce((now, one) => pick(helped, now, one)!, start)
  assert.equal(three.over, null)
  assert.equal(pick(helped, three, [three.free, 0])!.won[0]!.tries, TRIES)
})

test('il numero dice quante figure sono al posto giusto', () => {
  assert.deepEqual(plain.tickets.map((one) => hitsOf(one, plain.tickets[0]!)), [4, 1, 1, 2, 0]) // prettier-ignore
  const play = tries(START_MS, 3, 4).reduce((now, one) => pick(simple, now, one)!, opening(simple))
  assert.deepEqual(play.tried, [
    { ticket: 3, hits: 2 },
    { ticket: 4, hits: 0 },
  ])
  assert.deepEqual([play.over, play.level, play.coins], [null, 0, 0])
})

test('il vincente porta al livello dopo; finite le prove o il tempo, è finita', () => {
  const won = pick(simple, opening(simple), [START_MS + 2_000, 0])!
  assert.deepEqual([won.level, won.start, won.end], [1, START_MS + 2_000 + NEXT_MS, START_MS + 2_000 + NEXT_MS + 20_000])
  assert.deepEqual(won.won, [{ level: 0, ms: 2_000, tries: 1, coins: 97 }])
  assert.deepEqual([coinsOf(plain, 1, 0), coinsOf(plain, TRIES, 20_000), coinsOf(plain, 2, 10_000)], [100, 40, 75])
  const lost = run(...tries(START_MS, 1, 2, 3, 4))!
  assert.deepEqual(lost.over, { why: 'prove', at: START_MS + 3 * PAUSE_MS })
  // Chi ha sbagliato qualcosa resta un attimo in più a guardare quali figure erano giuste.
  const slow = { ...simple, lookMs: LOOK_MS }
  const start = (...tickets: number[]) => tries(START_MS, ...tickets).reduce((now, one) => pick(slow, now, one)!, opening(slow)).start
  assert.deepEqual([start(0), start(1, 0)], [START_MS + NEXT_MS, START_MS + PAUSE_MS + NEXT_MS + LOOK_MS])
  assert.equal(generateTicketData(seeded(1)).lookMs, LOOK_MS)
  // All'ultima prova si può ancora vincere.
  assert.equal(run(...tries(START_MS, 1, 2, 3, 0))!.won.length, 1)
  assert.deepEqual(run([START_MS, 1])!.over, { why: 'tempo', at: START_MS + 20_000 })
  assert.equal(advance(opening(simple), START_MS + 19_999).over, null)
  assert.equal(run([START_MS, 0], [START_MS + NEXT_MS, 0])!.over!.why, 'finito')
})

test('sempre più difficile, poco alla volta, e chi è più bravo va più avanti', () => {
  for (let n = 1; n < LEVELS; n++) {
    const [a, b] = [planOf(n - 1), planOf(n)]
    assert.ok(b.limitMs < a.limitMs && b.limitMs > a.limitMs * 0.9)
    assert.ok(b.tickets >= a.tickets && b.tickets <= a.tickets + 2 && b.figures >= a.figures && b.maybe >= a.maybe)
  }
  const scores = [
    { look: 1_800, slip: 0.25 },
    { look: 1_300, slip: 0.12 },
    { look: 900, slip: 0.06 },
    { look: 350, slip: 0.005 },
  ].map((skill, i) => {
    const random = seeded(40 + i)
    return DAYS.map((data) => replay(data, playTickets(data, { ...skill, random }))!.coins)
  })
  const means = scores.map((list) => list.reduce((a, b) => a + b, 0) / list.length)
  assert.deepEqual([...means].sort((a, b) => a - b), means) // prettier-ignore
  assert.ok(means[2]! > 400 && means[2]! < 850, `il giocatore medio: ${means[2]}`)
  assert.ok(new Set(scores[2]).size >= 34, 'i pareggi sono rari')
  assert.deepEqual([ticketAccuracy(0), ticketAccuracy(1_200)], [0, 100])
})

test('contano i gettoni, poi il tempo; le mosse impossibili non passano', () => {
  const score = (...picks: Pick[]) => countTickets(simple, { picks })
  assert.deepEqual(score(), { score: 0, tiebreak: 0 })
  assert.ok(score([START_MS + 100, 0])!.tiebreak > score([START_MS + 200, 0])!.tiebreak)
  assert.equal(score([START_MS - 1, 0]), null, 'prima della partenza')
  assert.equal(score([START_MS + 20_000, 0]), null, 'a tempo finito')
  assert.equal(score([START_MS, 5]), null, 'un biglietto che non c’è')
  assert.equal(score([START_MS, 1], [START_MS + PAUSE_MS - 1, 0]), null, 'troppo in fretta')
  assert.equal(score([START_MS, 1], [START_MS + PAUSE_MS, 1]), null, 'due volte lo stesso biglietto')
  assert.equal(score([START_MS, 0], [START_MS + NEXT_MS - 1, 0]), null, 'prima del livello nuovo')
  assert.equal(score(...tries(START_MS, 1, 2, 3, 4, 0)), null, 'con le prove finite')
  for (const one of [[0], [0.5, 0], [0, -1], [0, 12], [TICKET_LIMIT_MS + 1, 0]])
    assert.equal(ticketMoveSchema.safeParse({ picks: [one] }).success, false)
  const move = { picks: [[START_MS + 3_000, 0]] as Pick[] }
  assert.ok(acceptableTickets(simple, move, START_MS + 3_000) && !acceptableTickets(simple, move, START_MS + 1_400))
})

test('in gara: un turno solo, e i gettoni li conta il server', async () => {
  const s = await setup({ games: [ticketGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<TicketData>
  assert.deepEqual([challenge.game.id, challenge.data], ['biglietto', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as TicketData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<TicketData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, TICKET_LIMIT_MS])
  const move = playTickets(data, { look: 350, slip: 0, random: seeded(3) })
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'una partita intera in un istante')
  s.clock.advance(move.picks.at(-1)![0])
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<TicketData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ picks: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<TicketData>
  const scores = Object.fromEntries(seen.entries.map((e) => [e.player.name, e.score]))
  assert.deepEqual(scores, { vale: countTickets(data, move)!.score, luca: 0 })
  assert.ok(scores.vale! > 100)
})
