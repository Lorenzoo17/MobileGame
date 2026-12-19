import assert from 'node:assert/strict'
import { test } from 'node:test'
import { rollerGame } from '../server/games/roller.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import { ENDLESS_LEVELS } from '../shared/endless.ts'
import {
  acceptableMoves,
  allCells,
  BOARDS,
  cleared,
  countRoller,
  generateRollerData,
  playRoller,
  reachable,
  repeats,
  replay,
  roll,
  rollerAccuracy,
  rollerMoveSchema,
  runsOf,
  solveBoard,
  type Board,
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

const SQUARE: Board = { rows: ['###', '###', '###'], start: [0, 0] }

test('le pedane: tante, sempre più grandi e sempre possibili; il vuoto fa ricominciare la pedana', () => {
  for (const rows of BOARDS) {
    const board = { rows, start: allCells({ rows, start: [0, 0] })[0]! }
    assert.equal(reachable(board).size, allCells(board).length, rows.join('/'))
  }
  for (let i = 0; i < 20; i++) {
    const data = generateRollerData()
    assert.deepEqual([data.boards.length, data.limits.length], [ENDLESS_LEVELS, ENDLESS_LEVELS])
    data.boards.forEach((board, level) => {
      assert.ok(cleared(board, solveBoard(board)), board.rows.join('/'))
      assert.ok(board.rows.length <= 7 && board.rows[0]!.length <= 7, 'sta sullo schermo')
      assert.ok(data.limits[level]! / solveBoard(board).length >= 550, 'il tempo basta per una strada fatta senza esitare')
    })
    assert.ok(allCells(data.boards[12]!).length > allCells(data.boards[2]!).length)
  }
  // Sempre gli stessi numeri a caso: la generazione deve comunque finire.
  for (const stuck of [0, 0.5, 0.999]) assert.equal(generateRollerData(() => stuck).boards.length, ENDLESS_LEVELS)
  const fell = replay(SQUARE, 'EN')
  assert.deepEqual([fell.falls, fell.fell, fell.block, fell.colored.size], [1, true, { x: 0, y: 0, lie: 'up' }, 3], 'il colore resta')
  assert.equal(repeats(SQUARE, 'EWN'), 2, 'tornare indietro e cadere non colorano niente')
})

test('senza fine: pedane finite di fila, poi caselle colorate, poi meno mosse', () => {
  const data = generateRollerData()
  assert.equal(countRoller(data, playRoller(data, ENDLESS_LEVELS)).score, ENDLESS_LEVELS)
  const one = countRoller(data, playRoller(data, 1, 0))
  const more = countRoller(data, playRoller(data, 1, 2))
  assert.deepEqual([one.score, more.score], [1, 1])
  assert.ok(more.tiebreak > one.tiebreak, 'qualche casella in più sulla seconda pedana')
  // Stesse caselle, ma con un giro avanti e indietro in più: sta dietro.
  const path = solveBoard(data.boards[0]!)
  const roundabout = countRoller(data, { runs: [path[0]! + oppositeOf(path[0]!) + path, solveBoard(data.boards[1]!).slice(0, 2)] })
  assert.equal(Math.floor(more.tiebreak / 10_000), Math.floor(roundabout.tiebreak / 10_000))
  assert.ok(more.tiebreak > roundabout.tiebreak)
  // Una pedana saltata ferma il conto, anche se quelle dopo sono finite.
  assert.equal(countRoller(data, { runs: data.boards.map((b, i) => (i === 1 ? '' : solveBoard(b))) }).score, 1)
  assert.deepEqual(countRoller(data, { runs: [] }), { score: 0, tiebreak: 9_999 }, 'chi non muove non colora niente')
  assert.deepEqual([0, 1, 10, 16, 30].map(rollerAccuracy), [0, 10, 80, 100, 100])
  assert.equal(rollerMoveSchema.safeParse({ runs: ['NSEX'] }).success, false)
  assert.equal(acceptableMoves('E'.repeat(100), 2_000), false, 'cento giri in due secondi non si fanno')
  assert.equal(acceptableMoves('E'.repeat(100), 30_000), true)
})

test('le partite vecchie, con le mosse tutte di fila, si dividono pedana per pedana', () => {
  const boards = [SQUARE, { rows: ['####', '####'], start: [0, 0] } satisfies Board]
  const [a, b] = boards.map((board) => solveBoard(board)) as [string, string]
  assert.deepEqual(runsOf({ boards }, { moves: a + b }), { runs: [a, b] })
  assert.deepEqual(runsOf({ boards }, { moves: a.slice(0, 2) }), { runs: [a.slice(0, 2), ''] })
  assert.deepEqual(runsOf({ boards }, { runs: [a] }), { runs: [a] })
})

const oppositeOf = (dir: string) => ({ N: 'S', S: 'N', E: 'W', W: 'E' })[dir]!

test('in gara: una pedana alla volta con il suo tempo, e le mosse si rifanno sul server', async () => {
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
  const path = (i: number) => solveBoard(stored.boards[i]!)
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<Board>
  assert.deepEqual([first.current?.limitMs, first.current?.view], [stored.limits[0], stored.boards[0]], 'solo la prima pedana')
  assert.equal((await vale!.call('POST', `${attempt}/move`, { move: 'EW'.repeat(30) })).status, 422, 'troppe mosse per il tempo passato')
  s.clock.advance(8_000)
  const after = await vale!.call('POST', `${attempt}/move`, { move: path(0) })
  assert.deepEqual([after.status, after.body.finished], [200, false])
  // La seconda la finisce, sulla terza scade il tempo: partita chiusa.
  const end = await s.playRounds(vale!, group.id, [path(1), path(2).slice(0, 3)])
  assert.equal(end.body.finished, true)
  await s.playRounds(luca!, group.id, [path(0), null])
  await s.playRounds(sara!, group.id, [null])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<RollerData>
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.score, e.accuracy]),
    [
      ['vale', 2, rollerAccuracy(2)],
      ['luca', 1, 10],
      ['sara', 0, 0],
    ],
  )
})
