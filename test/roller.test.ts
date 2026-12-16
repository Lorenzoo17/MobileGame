import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rollerGame } from '../server/games/roller.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableMoves,
  allCells,
  BOARDS,
  countRoller,
  generateRollerData,
  reachable,
  repeats,
  replay,
  roll,
  ROLLER_LIMIT_MS,
  rollerAccuracy,
  rollerMoveSchema,
  solveAll,
  solveBoard,
  type RollerData,
} from '../shared/roller.ts'
import { setup } from './setup.ts'

test('il blocco rotola: in piedi tocca una casella, disteso due, e un giro intero lo rimette in piedi', () => {
  const up = { x: 2, y: 2, lie: 'up' } as const
  assert.deepEqual(roll(up, 'E'), { x: 3, y: 2, lie: 'x' })
  assert.deepEqual(roll(up, 'W'), { x: 0, y: 2, lie: 'x' })
  assert.deepEqual(roll(up, 'S'), { x: 2, y: 3, lie: 'y' })
  assert.deepEqual(roll(up, 'N'), { x: 2, y: 0, lie: 'y' })
  assert.deepEqual(roll(roll(up, 'E'), 'E'), { x: 5, y: 2, lie: 'up' })
  assert.deepEqual(roll(roll(up, 'E'), 'W'), up, 'avanti e indietro si torna dove si era')
  assert.deepEqual(roll(roll(up, 'E'), 'S'), { x: 3, y: 3, lie: 'x' }, 'disteso si può rotolare di lato')
  assert.deepEqual(roll(roll(up, 'S'), 'N'), up)
})

test('le pedane: ognuna si può colorare tutta, e il vuoto fa ricominciare la pedana', () => {
  for (const rows of BOARDS) {
    const board = { rows, start: allCells({ rows, start: [0, 0] })[0]! }
    assert.equal(reachable(board).size, allCells(board).length, rows.join('/'))
  }
  for (let i = 0; i < 30; i++) {
    const data = generateRollerData()
    assert.equal(data.boards.length, BOARDS.length)
    for (const board of data.boards) assert.equal(reachable(board).size, allCells(board).length)
    assert.equal(countRoller(data, { moves: solveAll(data) }).score, BOARDS.length)
  }
  const data: RollerData = { boards: [{ rows: ['###', '###', '###'], start: [0, 0] }] }
  const fell = replay(data, 'EN')
  assert.deepEqual([fell.falls, fell.block, fell.colored.size], [1, { x: 0, y: 0, lie: 'up' }, 3], 'il colore resta')
  assert.equal(repeats(data, 'EWN'), 2, 'tornare indietro e cadere non colorano niente')
})

test('punti: pedane finite, poi caselle colorate, poi meno mosse', () => {
  const data = generateRollerData()
  const all = solveAll(data)
  const first = solveBoard(data.boards[0]!)
  const full = countRoller(data, { moves: all })
  assert.equal(full.score, data.boards.length)
  assert.equal(rollerAccuracy(data, full.score, full.tiebreak), 100)
  const one = countRoller(data, { moves: first })
  const oneAndStart = countRoller(data, { moves: first + solveBoard(data.boards[1]!).slice(0, 2) })
  assert.equal(one.score, 1)
  assert.ok(oneAndStart.tiebreak > one.tiebreak, 'qualche casella in più sulla seconda pedana')
  // Stesse caselle, ma con un giro avanti e indietro in più: sta dietro.
  const wasted = countRoller(data, { moves: first.slice(0, 2) })
  const roundabout = countRoller(data, { moves: first.slice(0, 1) + oppositeOf(first[0]!) + first.slice(0, 2) })
  assert.equal(Math.floor(wasted.tiebreak / 1000), Math.floor(roundabout.tiebreak / 1000))
  assert.ok(wasted.tiebreak > roundabout.tiebreak)
  assert.deepEqual(countRoller(data, { moves: '' }), { score: 0, tiebreak: 999 }, 'chi non muove non colora niente')
  assert.equal(rollerMoveSchema.safeParse({ moves: 'NSEX' }).success, false)
  assert.equal(acceptableMoves('E'.repeat(100), 2_000), false, 'cento giri in due secondi non si fanno')
  assert.equal(acceptableMoves('E'.repeat(100), 30_000), true)
})

const oppositeOf = (dir: string) => ({ N: 'S', S: 'N', E: 'W', W: 'E' })[dir]!

test('in gara: un turno da 60 secondi, le mosse si rifanno sul server', async () => {
  const s = await setup({ games: [rollerGame] })
  const {
    people: [vale, luca, sara],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca', 'sara')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<RollerData>
  assert.deepEqual([challenge.game.id, challenge.data], ['rullo', null])
  const stored = s.ctx.daos.challenges.find(group.id, date)!.data as RollerData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<RollerData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, ROLLER_LIMIT_MS])
  const all = solveAll(stored)
  assert.equal((await vale!.call('POST', `${attempt}/move`, { move: all })).status, 422, 'troppe mosse per il tempo passato')
  s.clock.advance(20_000)
  assert.equal((await vale!.call('POST', `${attempt}/move`, { move: all })).status, 200)
  const two = solveBoard(stored.boards[0]!) + solveBoard(stored.boards[1]!)
  await s.playRounds(luca!, group.id, [two])
  await s.playRounds(sara!, group.id, [null])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<RollerData>
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.score, e.accuracy]),
    [
      ['vale', 6, 100],
      ['luca', 2, 34],
      ['sara', 0, 0],
    ],
  )
})
