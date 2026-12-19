import { z } from 'zod'
import { curveAccuracy, ENDLESS_LEVELS, shrink, type AccuracyCurve } from './endless.ts'

/*
 * Rullo di colore: un blocco 1 × 1 × 2 rotola su una pedana e colora le caselle che tocca.
 * In piedi tocca una casella, disteso due; chi cade nel vuoto riparte dall'inizio della pedana, con i colori che restano.
 * Senza fine: ogni livello è una pedana, sempre più grande e con meno tempo per ogni mossa; se il tempo finisce
 * prima di averla colorata tutta, la partita è finita. Il server rifà le mosse e conta.
 */

/** Il giro più veloce che il telefono permette: serve a scartare le partite impossibili. */
export const MIN_MOVE_MS = 100

/** La precisione: pedane finite → percentuale. Si ritocca qui. */
export const ROLLER_ACCURACY: AccuracyCurve = [
  [0, 0],
  [1, 10],
  [5, 50],
  [10, 80],
  [16, 100],
]
export const rollerAccuracy = (score: number) => curveAccuracy(ROLLER_ACCURACY, score)

export type Dir = 'N' | 'S' | 'E' | 'W'
export type Cell = [x: number, y: number]
export type Board = { rows: string[]; start: Cell }
/** Le pedane, una per livello, e il tempo di ognuna in millisecondi. */
export type RollerData = { boards: Board[]; limits: number[] }
/** Le mosse fatte su ogni pedana. */
export type RollerMove = { runs: string[] }
/** In piedi su (x, y); disteso lungo x su (x, y) e (x+1, y); disteso lungo y su (x, y) e (x, y+1). */
export type Block = { x: number; y: number; lie: 'up' | 'x' | 'y' }

export const DIRS: Dir[] = ['N', 'E', 'S', 'W']
const key = (x: number, y: number) => `${x},${y}`

export const cellsOf = (block: Block): Cell[] =>
  block.lie === 'up'
    ? [[block.x, block.y]]
    : block.lie === 'x'
      ? [
          [block.x, block.y],
          [block.x + 1, block.y],
        ]
      : [
          [block.x, block.y],
          [block.x, block.y + 1],
        ]

/** Un quarto di giro verso una direzione. */
export function roll(b: Block, dir: Dir): Block {
  const { x, y } = b
  if (b.lie === 'up') {
    if (dir === 'E') return { x: x + 1, y, lie: 'x' }
    if (dir === 'W') return { x: x - 2, y, lie: 'x' }
    if (dir === 'S') return { x, y: y + 1, lie: 'y' }
    return { x, y: y - 2, lie: 'y' }
  }
  if (b.lie === 'x') {
    if (dir === 'E') return { x: x + 2, y, lie: 'up' }
    if (dir === 'W') return { x: x - 1, y, lie: 'up' }
    return { x, y: y + (dir === 'S' ? 1 : -1), lie: 'x' }
  }
  if (dir === 'S') return { x, y: y + 2, lie: 'up' }
  if (dir === 'N') return { x, y: y - 1, lie: 'up' }
  return { x: x + (dir === 'E' ? 1 : -1), y, lie: 'y' }
}

export const isCell = (board: Board, x: number, y: number) => board.rows[y]?.[x] === '#'
export const fits = (board: Board, block: Block) => cellsOf(block).every(([x, y]) => isCell(board, x, y))
export const allCells = (board: Board): Cell[] =>
  board.rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === '#' ? [[x, y] as Cell] : [])))
export const startBlock = (board: Board): Block => ({ x: board.start[0], y: board.start[1], lie: 'up' })

/** Le caselle che il blocco può toccare partendo dall'inizio: devono essere tutte, se no la pedana non si finisce. */
export function reachable(board: Board) {
  const seen = new Set<string>()
  const touched = new Set<string>()
  const queue = [startBlock(board)]
  while (queue.length > 0) {
    const b = queue.pop()!
    const id = `${b.x},${b.y},${b.lie}`
    if (seen.has(id) || !fits(board, b)) continue
    seen.add(id)
    for (const [x, y] of cellsOf(b)) touched.add(key(x, y))
    for (const dir of DIRS) queue.push(roll(b, dir))
  }
  return touched
}

export type RollerState = {
  block: Block
  colored: Set<string>
  moves: number
  falls: number
  /** L'ultima mossa è finita nel vuoto. */
  fell: boolean
  /** Colorata tutta: la pedana è finita. */
  done: boolean
}

export const firstState = (board: Board): RollerState => ({
  block: startBlock(board),
  colored: new Set([key(...board.start)]),
  moves: 0,
  falls: 0,
  fell: false,
  done: false,
})

/** Una mossa sola, senza toccare lo stato di prima. Finita la pedana, le mosse non contano più. */
export function advance(board: Board, before: RollerState, dir: Dir): RollerState {
  if (before.done) return before
  const moves = before.moves + 1
  const block = roll(before.block, dir)
  if (!fits(board, block)) return { ...before, moves, falls: before.falls + 1, fell: true, block: startBlock(board) }
  const colored = new Set(before.colored)
  for (const [x, y] of cellsOf(block)) colored.add(key(x, y))
  return { ...before, moves, block, colored, fell: false, done: colored.size === allCells(board).length }
}

/** La pedana rifatta mossa per mossa, fino a dove si vuole. */
export function replay(board: Board, moves: string, upTo = moves.length): RollerState {
  let state = firstState(board)
  for (const dir of moves.slice(0, upTo) as Iterable<Dir>) state = advance(board, state, dir)
  return state
}
export const cleared = (board: Board, moves: string | null | undefined) => replay(board, moves ?? '').done

/** Le mosse che non colorano niente di nuovo: si ripassa su caselle già fatte o si cade. */
export function repeats(board: Board, moves: string, upTo = moves.length) {
  let state = firstState(board)
  let count = 0
  for (const dir of moves.slice(0, upTo) as Iterable<Dir>) {
    const next = advance(board, state, dir)
    if (next.moves > state.moves && next.colored.size === state.colored.size) count++
    state = next
  }
  return count
}

export const cellKey = key

/** Quante pedane di fila sono state finite. */
export function boardsDone({ boards }: RollerData, { runs }: RollerMove) {
  const i = boards.findIndex((board, n) => !cleared(board, runs[n]))
  return i < 0 ? boards.length : i
}

/** Pedane finite; a parità, caselle colorate su quella non finita, poi meno mosse. */
export function countRoller(data: RollerData, move: RollerMove) {
  const score = boardsDone(data, move)
  const last = data.boards[score]
  const run = move.runs[score] ?? ''
  // Chi non muove nemmeno una volta non ha colorato niente: la casella di partenza non conta.
  const cells = last && run ? replay(last, run).colored.size : 0
  const moves = data.boards.slice(0, score + 1).reduce((sum, board, i) => sum + replay(board, move.runs[i] ?? '').moves, 0)
  return { score, tiebreak: cells * 10_000 + Math.max(0, 9_999 - moves) }
}

/** Le sfide nate quando le pedane erano sei in 60 secondi hanno le mosse tutte di fila: qui si dividono pedana per pedana. */
export function runsOf({ boards }: Pick<RollerData, 'boards'>, move: RollerMove | { moves: string }): RollerMove {
  if ('runs' in move) return move
  let rest = move.moves
  return {
    runs: boards.map((board) => {
      const { moves } = replay(board, rest)
      const run = rest.slice(0, moves)
      rest = rest.slice(moves)
      return run
    }),
  }
}

export const rollerRunSchema = z
  .string()
  .regex(/^[NSEW]*$/)
  .max(600)
export const rollerMoveSchema = z.strictObject({ runs: z.array(rollerRunSchema).max(ENDLESS_LEVELS) })
export const acceptableMoves = (moves: string, elapsedMs: number) => moves.length <= elapsedMs / MIN_MOVE_MS + 10

// ---------------------------------------------------------------- Le pedane

type Random = () => number

/** Le pedane di riserva, disegnate a mano: le prime due aprono sempre la partita. */
export const BOARDS: string[][] = [
  ['###', '###', '###'],
  ['###.', '###.', '####', '####'],
  ['######', '##..##', '######'],
  ['###...', '######', '######', '...###'],
  ['.####.', '######', '##..##', '######', '.####.'],
  ['#####..', '#####..', '##.####', '..#####', '..#####'],
]

/** Quanto è grande la pedana di un livello: dal quindicesimo non cresce più, ma il tempo continua a calare. */
export function sizeOf(level: number) {
  const side = Math.min(7, 5 + Math.floor((level - 2) / 4))
  return { w: Math.min(6, side), h: side, cells: Math.min(34, 13 + Math.round(level * 1.5)) }
}

/**
 * Il tempo di una pedana: un attimo per guardarla, più un tanto per ogni mossa della strada di solveBoard.
 * All'inizio si può pensare con calma, poi sempre meno.
 */
export const limitOf = (level: number, moves: number) => Math.round(4 + moves * shrink(1.7, 0.93, level, 0.55)) * 1000

/** Una pedana girata e specchiata: la stessa difficoltà, ma diversa ogni giorno. */
function turned(rows: string[], quarter: number, mirror: boolean): string[] {
  let grid = rows.map((r) => [...r])
  if (mirror) grid = grid.map((r) => r.reverse())
  for (let i = 0; i < quarter; i++) grid = grid[0]!.map((_, x) => grid.map((r) => r[x]!).reverse())
  return grid.map((r) => r.join(''))
}

/** Una forma a caso: rettangoli attaccati uno all'altro, finché ci sono abbastanza caselle. I buchi nascono da soli. */
function shapeOf(level: number, random: Random): string[] {
  const { w, h, cells } = sizeOf(level)
  const grid = Array.from({ length: h }, () => Array.from({ length: w }, () => '.'))
  const list: Cell[] = [[Math.floor(random() * w), Math.floor(random() * h)]]
  // Con un limite: deve finire sempre, qualunque numero esca. Una forma venuta male la scarta generateBoard.
  for (let tries = 0; list.length < cells && tries < 300; tries++) {
    const [cx, cy] = list[Math.floor(random() * list.length)]!
    const long = random() < 0.5
    const [rw, rh] = long ? [3, 2] : [2, 3]
    const [x0, y0] = [cx - Math.floor(random() * rw), cy - Math.floor(random() * rh)]
    for (let y = Math.max(0, y0); y < Math.min(h, y0 + rh); y++)
      for (let x = Math.max(0, x0); x < Math.min(w, x0 + rw); x++)
        if (grid[y]![x] === '.') {
          grid[y]![x] = '#'
          list.push([x, y])
        }
  }
  // Via le righe e le colonne vuote intorno.
  const rows = grid.map((r) => r.join('')).filter((r) => r.includes('#'))
  const columns = [...rows[0]!].map((_, x) => x).filter((x) => rows.some((r) => r[x] === '#'))
  return rows.map((r) => columns.map((x) => r[x]).join(''))
}

/** Si parte da una casella dell'angolo in alto a sinistra, la prima che c'è. */
const startingAt = (rows: string[]): Board => ({ rows, start: allCells({ rows, start: [0, 0] })[0]! })

/** La pedana di un livello: dalla terza in poi è nuova ogni volta, ma si può sempre colorare tutta. */
export function generateBoard(level: number, random: Random = Math.random): Board {
  const spin = (rows: string[]) => startingAt(turned(rows, Math.floor(random() * 4), random() < 0.5))
  if (level < 2) return spin(BOARDS[level]!)
  for (let tries = 0; tries < 200; tries++) {
    const board = startingAt(shapeOf(level, random))
    const total = allCells(board).length
    // Niente pedane dove si ripassa troppo: sarebbero solo lunghe.
    if (reachable(board).size === total && solveBoard(board).length <= total * 1.6) return board
  }
  return spin(BOARDS.at(-1)!)
}

export function generateRollerData(random: Random = Math.random): RollerData {
  const boards = Array.from({ length: ENDLESS_LEVELS }, (_, level) => generateBoard(level, random))
  return { boards, limits: boards.map((board, level) => limitOf(level, solveBoard(board).length)) }
}

/**
 * Una strada che colora tutta la pedana: si va sempre verso la casella non colorata più vicina,
 * cercando fra le mosse possibili. Serve ai dati di prova e ai test.
 */
export function solveBoard(board: Board, from: Block = startBlock(board), colored = new Set([key(...board.start)])): string {
  const total = allCells(board).length
  let block = from
  let path = ''
  const painted = new Set(colored)
  while (painted.size < total) {
    // Ricerca in ampiezza fino a una posizione che colora almeno una casella nuova.
    const seen = new Set<string>([`${block.x},${block.y},${block.lie}`])
    const queue: { b: Block; p: string }[] = [{ b: block, p: '' }]
    let found: { b: Block; p: string } | null = null
    while (queue.length > 0 && !found) {
      const { b, p } = queue.shift()!
      for (const dir of DIRS) {
        const n = roll(b, dir)
        const id = `${n.x},${n.y},${n.lie}`
        if (seen.has(id) || !fits(board, n)) continue
        seen.add(id)
        if (cellsOf(n).some(([x, y]) => !painted.has(key(x, y)))) {
          found = { b: n, p: p + dir }
          break
        }
        queue.push({ b: n, p: p + dir })
      }
    }
    if (!found) return path
    // Si percorre la strada colorando anche le caselle intermedie.
    for (const dir of found.p as Iterable<Dir>) {
      block = roll(block, dir)
      for (const [x, y] of cellsOf(block)) painted.add(key(x, y))
    }
    path += found.p
  }
  return path
}

/** Una partita giocata bene per un certo numero di pedane, poi qualche mossa sulla successiva. */
export function playRoller({ boards }: RollerData, levels: number, extra = 3): RollerMove {
  return { runs: boards.map((board, i) => (i < levels ? solveBoard(board) : i === levels ? solveBoard(board).slice(0, extra) : '')) }
}

export const sampleRollerMoves = (data: RollerData): RollerMove[] => [6, 4, 2, 1, 0].map((n) => playRoller(data, n))
