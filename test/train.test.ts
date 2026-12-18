import assert from 'node:assert/strict'
import { test } from 'node:test'
import { trainGame } from '../server/games/train.ts'
import type { AttemptDto, ChallengeDto } from '../shared/api.ts'
import {
  advance,
  countTrain,
  DIRS,
  firstState,
  generateTrainData,
  playTrain,
  pointsOf,
  replay,
  rulesOf,
  solve,
  targetOf,
  trainAccuracy,
  trainMoveSchema,
  TRAIN_LIMITS_MS,
  type Dir,
  type TrainData,
  type TrainMap,
  type TrainState,
} from '../shared/train.ts'
import { setup } from './setup.ts'

const map = (rows: string[], moves: number, train: TrainMap['train'] = [[1, 0], [0, 0]]): TrainMap => ({ rows, moves, train }) // prettier-ignore

test('ogni casella costa una mossa; il gettone ne dà 3 e aggancia un vagone', () => {
  const m = map(['##o##f'], 3)
  const token = replay(m, 'E')!
  assert.deepEqual([token.moves, token.train, token.status], [5, [[2, 0], [1, 0], [0, 0]], 'run']) // prettier-ignore
  const end = replay(m, 'EEEE')!
  assert.deepEqual([end.moves, end.status, end.train.length], [2, 'arrived', 3])
  assert.equal(pointsOf(m, { path: 'EEEE', ms: 0 }), 12)
  assert.equal(pointsOf(m, { path: 'EEE', ms: 0 }), 0, 'non è arrivato')
  assert.equal(replay(m, 'EEEEE'), null, 'alla bandiera il livello è finito')
  assert.equal(replay(m, 'W'), null, 'indietro c’è il vagone')
  assert.equal(replay(m, 'N'), null, 'fuori dalla mappa non si va')
  assert.equal(replay(map(['#####f'], 2), 'EE')!.status, 'empty', 'mosse finite prima della bandiera')
  assert.equal(replay(map(['###f'], 2), 'EE')!.status, 'arrived', 'l’ultima mossa vale ancora')
})

test('casse, cancello, assi che cadono e trenino bloccato', () => {
  assert.equal(replay(map(['##xf'], 5), 'E'), null)
  const gate = map(['###gf', '..b..'], 9)
  assert.equal(replay(gate, 'EE'), null, 'cancello chiuso')
  assert.equal(replay(gate, 'ES')!.open, true)
  const plank = map(['##w##f'], 9)
  assert.equal(replay(plank, 'EE')!.fallen.size, 0, 'il vagone ci sta ancora sopra')
  assert.deepEqual([...replay(plank, 'EEE')!.fallen], ['2,0'])
  assert.equal(replay(map(['###', '..f'], 9), 'E')!.status, 'run')
  assert.equal(replay(map(['###', 'f..'], 9), 'E')!.status, 'stuck')
  // In un giro di 4 caselle la testa può prendere il posto che la coda sta lasciando.
  const ring = map(['##', 'o#', 'f.'], 9, [[0, 0], [1, 0]]) // prettier-ignore
  const full = replay(ring, 'S')!
  assert.equal(full.train.length, 3)
  assert.deepEqual(targetOf(ring, full, 'E'), [1, 1])
})

/** La strada migliore cercata alla maniera lenta, con le regole vere: deve dare lo stesso numero del risolutore. */
function slowBest(m: TrainMap) {
  let best = -1
  const seen = new Map<string, number>()
  const visit = (state: TrainState) => {
    const id = JSON.stringify([state.train, [...state.taken].sort(), [...state.fallen].sort(), state.open])
    if ((seen.get(id) ?? -1) >= state.moves) return
    seen.set(id, state.moves)
    for (const dir of DIRS) {
      const next = advance(m, state, dir)
      if (next?.status === 'arrived') best = Math.max(best, next.moves)
      else if (next?.status === 'run') visit(next)
    }
  }
  visit(firstState(m))
  return best
}

test('mappe generate: si possono sempre finire, mai andando dritti, e il risolutore conta come le regole', () => {
  for (let i = 0; i < 4; i++) {
    const data = generateTrainData()
    assert.equal(data.maps.length, TRAIN_LIMITS_MS.length)
    data.maps.forEach((m, level) => {
      const rules = rulesOf(level)
      const best = solve(m)!
      const end = replay(m, best.path)!
      assert.deepEqual([end.status, end.moves], ['arrived', rules.spare], `livello ${level + 1}`)
      assert.ok(end.taken.size >= 1, 'senza gettoni non si arriva')
      const all = m.rows.join('')
      assert.equal(all.split('f').length - 1, 1)
      assert.equal(all.includes('g'), rules.gate)
      if (level < 10) assert.equal(slowBest(m), best.left, `livello ${level + 1}`)
    })
  }
  const sizes = [0, 2, 5, 8].map((l) => rulesOf(l).cells)
  assert.deepEqual(sizes, [...sizes].sort((a, b) => a - b), 'mappe sempre più grandi') // prettier-ignore
  assert.ok(TRAIN_LIMITS_MS.at(-1)! < TRAIN_LIMITS_MS[8]!, 'e poi meno tempo')
})

test('senza fine: 10 punti a livello più le mosse avanzate, fino al primo non finito', () => {
  const data = generateTrainData()
  const good = playTrain(data, 3, 10_000)
  const points = [0, 1, 2].reduce((sum, i) => sum + 10 + rulesOf(i).spare, 0)
  const time = [0, 1, 2].reduce((sum, i) => sum + TRAIN_LIMITS_MS[i]! - 10_000, 0)
  assert.deepEqual(countTrain(data, good), { score: points, tiebreak: time })
  const broken = { runs: good.runs.map((r, i) => (i === 0 ? { ...r, path: '' } : r)) }
  assert.deepEqual(countTrain(data, broken), { score: 0, tiebreak: 0 }, 'dopo il primo errore non conta più niente')
  const first = firstState(data.maps[0]!)
  const wall = DIRS.find((d) => !targetOf(data.maps[0]!, first, d))!
  assert.equal(countTrain(data, { runs: [{ path: wall, ms: 0 }] }), null, 'una strada impossibile si rifiuta')
  assert.ok(trainMoveSchema.safeParse(good).success)
  assert.ok(!trainMoveSchema.safeParse({ runs: [{ path: 'X', ms: 0 }] }).success)
  assert.deepEqual([0, 12, 36, 60, 96, 300].map(trainAccuracy), [0, 20, 60, 85, 100, 100])
})

test('in gara: una mappa alla volta, il tempo lo misura il server, strade impossibili rifiutate', async () => {
  const s = await setup({ games: [trainGame] })
  const {
    people: [vale],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<TrainData>
  assert.deepEqual([challenge.game.id, challenge.data], ['trenino', null])
  const stored = s.ctx.daos.challenges.find(group.id, date)!.data as TrainData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<TrainMap>
  assert.deepEqual([first.current?.view, first.current?.limitMs], [stored.maps[0], TRAIN_LIMITS_MS[0]])
  assert.ok(!JSON.stringify(first).includes(JSON.stringify(stored.maps[1]!.rows)), 'della mappa dopo non si sa niente')

  const start = firstState(stored.maps[0]!)
  const wall = DIRS.find((d) => !targetOf(stored.maps[0]!, start, d)) as Dir
  const refused = await vale!.call('POST', `${attempt}/move`, { move: { path: wall, ms: 0 } })
  assert.equal(refused.body.error.code, 'INVALID_MOVE')

  s.clock.advance(8_000)
  const path = solve(stored.maps[0]!)!.path
  const done = (await vale!.call('POST', `${attempt}/move`, { move: { path, ms: 1 } })).body as AttemptDto<TrainMap, { ms: number }>
  assert.equal(done.finished, false)
  const { ms } = done.done[0]!.move!
  assert.ok(ms >= 8_000 && ms < 10_000, 'il telefono aveva detto 1 millisecondo')

  await vale!.call('POST', `${attempt}/next`, {})
  s.clock.advance(5_000)
  const end = (await vale!.call('POST', `${attempt}/move`, { move: { path: '', ms: 5_000 } })).body as AttemptDto<TrainMap>
  assert.equal(end.finished, true, 'un livello non finito chiude la partita')
})
