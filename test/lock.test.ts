import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lockGame } from '../server/games/lock.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableLock,
  BACK_MS,
  coinsOf,
  countCoins,
  generateLockData,
  lastOf,
  LEVELS,
  LOCK_LIMIT_MS,
  lockAccuracy,
  lockMoveSchema,
  NEXT_MS,
  opennessAt,
  opening,
  planOf,
  playLock,
  pushAt,
  replay,
  STAGE_MS,
  START_MS,
  type Lock,
  type LockData,
  type Push,
} from '../shared/lock.ts'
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
const DAYS = Array.from({ length: 40 }, (_, i) => generateLockData(seeded(i)))

/** Una serratura semplice: il punto è a 40 gradi, il giro dura mezzo secondo, la forcina ne resiste uno. */
const plain: Lock = { span: 900, spots: [400], decoy: null, sweet: 50, near: 500, turnMs: 500, toughMs: 1_000, marks: 9 }
const twice: Lock = { ...plain, spots: [400, -400] }
const simple: LockData = { locks: [plain, twice, plain] }
const run = (...pushes: Push[]) => replay(simple, { pushes })

test('le serrature sono fatte bene: il punto giusto è raggiungibile e non è mai dove si comincia', () => {
  for (const { locks } of [...DAYS, ...[0, 0.5, 0.999].map((x) => generateLockData(() => x))]) {
    assert.equal(locks.length, LEVELS)
    for (const [n, lock] of locks.entries()) {
      assert.ok(lock.spots.length === 1 || (n >= 3 && lock.spots.length === 2 && lock.decoy === null))
      for (const [stage, spot] of lock.spots.entries()) {
        assert.ok(Math.abs(spot) + lock.sweet <= lock.span)
        assert.equal(opennessAt(lock, stage, spot), 1)
      }
      assert.ok(opennessAt(lock, 0, 0) < 1, `livello ${n + 1}: aperta senza cercare`)
      if (lock.decoy !== null) assert.ok(opennessAt(lock, 0, lock.decoy) < 0.8)
    }
  }
})

test('più si è vicini più la serratura gira, ma si apre solo nel punto giusto', () => {
  assert.deepEqual([350, 450].map((a) => opennessAt(plain, 0, a)), [1, 1]) // prettier-ignore
  let before = 1
  for (let angle = 349; angle >= -900; angle -= 10) {
    const open = opennessAt(plain, 0, angle)
    assert.ok(open <= before && open < 0.95 && open > 0)
    before = open
  }
  // Da una parte e dall'altra è uguale: non si capisce da che lato stia il punto.
  assert.equal(opennessAt(plain, 0, 200), opennessAt(plain, 0, 600))
  const trick = { ...plain, decoy: -600 }
  assert.ok(opennessAt(trick, 0, -600) > 0.7 && opennessAt(trick, 0, -600) < 0.8)
})

test('nel punto giusto si apre; altrove si blocca, e a insistere la forcina si rompe', () => {
  const won = run([START_MS, 400, 500])!
  assert.deepEqual([won.lock, won.opened.length, won.free], [1, 1, START_MS + 500 + NEXT_MS])
  // Lasciando presto nel punto giusto non succede niente.
  const early = run([START_MS, 400, 300])!
  assert.deepEqual([early.lock, early.worn, early.free], [0, 0, START_MS + 300 + BACK_MS])
  const { jam, end } = pushAt(simple, opening(), 100)
  assert.ok(jam! > 0 && end === jam! + 1_000)
  const stuck = run([START_MS, 100, jam! + 400])!
  assert.deepEqual([stuck.worn, stuck.over, stuck.tries.length], [400, null, 1])
  assert.deepEqual(run([START_MS, 100, end])!.over, { why: 'rotta', at: START_MS + end, angle: 100 })
  // Quello che è consumato resta consumato: la seconda volta si rompe prima.
  const again = START_MS + jam! + 400 + BACK_MS
  assert.equal(run([START_MS, 100, jam! + 400], [again, 100, jam! + 600])!.over!.why, 'rotta')
  assert.equal(run([START_MS, 100, jam! + 400], [again, 100, jam! + 601]), null)
})

test('con due mandate il punto cambia, e la forcina nuova arriva con lo scrigno dopo', () => {
  const { jam } = pushAt(simple, opening(), 100)
  const first: Push = [START_MS, 100, jam! + 300]
  const open: Push = [START_MS + jam! + 300 + BACK_MS, 400, 500]
  const next = open[0] + 500 + NEXT_MS
  const half = run(first, open, [next, 400, 500])!
  assert.deepEqual([half.lock, half.stage, half.worn, half.free], [1, 1, 0, next + 500 + STAGE_MS])
  const second = next + 500 + STAGE_MS
  assert.equal(run(first, open, [next, 400, 500], [second, -400, 500])!.lock, 2)
  const last = second + 500 + NEXT_MS
  const all = run(first, open, [next, 400, 500], [second, -400, 500], [last, 400, 500])!
  assert.equal(all.over!.why, 'finito')
  assert.equal(all.coins, all.opened.reduce((sum, one) => sum + one.coins, 0)) // prettier-ignore
  assert.deepEqual([coinsOf(plain, 0, 1_000), coinsOf(plain, 1_000, 60_000), coinsOf(plain, 500, 1_000)], [100, 40, 85])
})

test('sempre più difficile, poco alla volta, e chi è più bravo apre più scrigni', () => {
  for (let n = 1; n < LEVELS; n++) {
    const [a, b] = [planOf(n - 1), planOf(n)]
    for (const key of ['sweet', 'near', 'toughMs', 'turnMs'] as const) assert.ok(b[key] <= a[key] && b[key] >= a[key] * 0.9 - 1, key)
    assert.ok(b.span >= a.span)
  }
  const scores = [
    { react: 480, shaky: 45, blur: 0.18 },
    { react: 360, shaky: 30, blur: 0.11 },
    { react: 280, shaky: 20, blur: 0.07 },
    { react: 170, shaky: 9, blur: 0.025 },
  ].map((skill, i) => {
    const random = seeded(40 + i)
    return DAYS.map((data) => replay(data, playLock(data, { ...skill, random }))!.coins)
  })
  const means = scores.map((list) => list.reduce((a, b) => a + b, 0) / list.length)
  assert.deepEqual([...means].sort((a, b) => a - b), means) // prettier-ignore
  assert.ok(means[2]! > 400 && means[2]! < 850, `il giocatore medio: ${means[2]}`)
  assert.ok(new Set(scores[2]).size >= 34, 'i pareggi sono rari')
  assert.deepEqual([lockAccuracy(0), lockAccuracy(1_250)], [0, 100])
})

test('contano i gettoni, poi il tempo; le mosse impossibili non passano', () => {
  const score = (...pushes: Push[]) => countCoins(simple, { pushes })
  assert.deepEqual(score(), { score: 0, tiebreak: 0 })
  assert.ok(score([START_MS, 400, 500])!.tiebreak > score([START_MS + 200, 400, 500])!.tiebreak)
  assert.equal(score([START_MS - 1, 400, 500]), null, 'prima della partenza')
  assert.equal(score([START_MS, 400, 501]), null, 'ancora premuto dopo che si è aperta')
  assert.equal(score([START_MS, 901, 100]), null, 'fuori dalla corona')
  assert.equal(score([START_MS, 400, 300], [START_MS + 310, 400, 500]), null, 'la serratura non è ancora tornata indietro')
  assert.equal(score([START_MS, 100, pushAt(simple, opening(), 100).end], [START_MS + 5_000, 400, 500]), null, 'con la forcina rotta')
  for (const one of [
    [0, 0],
    [0.5, 0, 0],
    [0, 1_501, 0],
    [-1, 0, 0],
    [0, 0, LOCK_LIMIT_MS + 1],
  ])
    // prettier-ignore
    assert.equal(lockMoveSchema.safeParse({ pushes: [one] }).success, false)
  const move = { pushes: [[START_MS + 2_000, 400, 500]] as Push[] }
  assert.ok(acceptableLock(simple, move, START_MS + 2_400) && !acceptableLock(simple, move, START_MS + 900))
})

test('in gara: un turno solo, e gli scrigni li apre il server', async () => {
  const s = await setup({ games: [lockGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<LockData>
  assert.deepEqual([challenge.game.id, challenge.data], ['scrigno', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as LockData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<LockData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, LOCK_LIMIT_MS])
  const move = playLock(data, { react: 170, shaky: 9, blur: 0.025, random: seeded(3) })
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'una partita intera in un istante')
  s.clock.advance(lastOf(move))
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<LockData>
  assert.equal(done.finished, true)
  await s.playRounds(luca!, group.id, [{ pushes: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<LockData>
  const scores = Object.fromEntries(seen.entries.map((e) => [e.player.name, e.score]))
  assert.deepEqual(scores, { vale: countCoins(data, move)!.score, luca: 0 })
  assert.ok(scores.vale! > 100)
})
