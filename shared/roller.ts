import { z } from 'zod'

/*
 * Rullo di colore: un blocco 1 × 1 × 2 rotola su delle pedane e colora le caselle che tocca.
 * In piedi tocca una casella, disteso due. Colorata tutta una pedana si passa alla successiva;
 * chi cade nel vuoto riparte dall'inizio della pedana, con i colori che restano.
 * La partita è la lista delle mosse: il server la rifà da capo e conta.
 */

export const ROLLER_LIMIT_MS = 60_000
/** Il giro più veloce che il telefono permette: serve a scartare le partite impossibili. */
export const MIN_MOVE_MS = 100

export type Dir = 'N' | 'S' | 'E' | 'W'
export type Cell = [x: number, y: number]
export type Board = { rows: string[]; start: Cell }
export type RollerData = { boards: Board[] }
export type RollerMove = { moves: string }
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
  /** La pedana su cui si sta giocando (uguale al numero di pedane finite). */
  board: number
  block: Block
  colored: Set<string>
  moves: number
  falls: number
  /** L'ultima mossa è finita nel vuoto. */
  fell: boolean
}

export const firstState = (data: RollerData): RollerState => {
  const first = data.boards[0]!
  return { board: 0, block: startBlock(first), colored: new Set([key(...first.start)]), moves: 0, falls: 0, fell: false }
}

/** Com'è finita una mossa: ha rotolato, è caduta nel vuoto o ha finito la pedana. */
export type Step = 'roll' | 'fall' | 'board'

/** Una mossa sola, senza toccare lo stato di prima. Finite le pedane, le mosse non contano più. */
export function advance(data: RollerData, before: RollerState, dir: Dir): { state: RollerState; step: Step } {
  const board = data.boards[before.board]
  if (!board) return { state: before, step: 'roll' }
  const state = { ...before, colored: new Set(before.colored), moves: before.moves + 1 }
  const next = roll(state.block, dir)
  if (!fits(board, next)) {
    return { state: { ...state, falls: state.falls + 1, fell: true, block: startBlock(board) }, step: 'fall' }
  }
  state.fell = false
  state.block = next
  for (const [x, y] of cellsOf(next)) state.colored.add(key(x, y))
  if (state.colored.size < allCells(board).length) return { state, step: 'roll' }
  const following = data.boards[before.board + 1]
  return {
    state: {
      ...state,
      board: before.board + 1,
      colored: new Set(following ? [key(...following.start)] : []),
      block: following ? startBlock(following) : next,
    },
    step: 'board',
  }
}

/** La partita rifatta mossa per mossa, fino a dove si vuole. */
export function replay(data: RollerData, moves: string, upTo = moves.length): RollerState {
  let state = firstState(data)
  for (const dir of moves.slice(0, upTo) as Iterable<Dir>) {
    if (!data.boards[state.board]) break
    state = advance(data, state, dir).state
  }
  return state
}

/** Le mosse che non colorano niente di nuovo: si ripassa su caselle già fatte o si cade. */
export function repeats(data: RollerData, moves: string, upTo = moves.length) {
  let state = firstState(data)
  let count = 0
  for (const dir of moves.slice(0, upTo) as Iterable<Dir>) {
    if (!data.boards[state.board]) break
    const { state: next, step } = advance(data, state, dir)
    if (step === 'fall' || (step === 'roll' && next.colored.size === state.colored.size)) count++
    state = next
  }
  return count
}

export const isColored = (state: RollerState, x: number, y: number) => state.colored.has(key(x, y))
export const cellKey = key

/** Pedane finite; a parità, caselle colorate su quella in corso, poi meno mosse. */
export function countRoller(data: RollerData, move: RollerMove) {
  const state = replay(data, move.moves)
  // Chi non muove nemmeno una volta non ha colorato niente: la casella di partenza non conta.
  const current = data.boards[state.board] && state.moves > 0 ? state.colored.size : 0
  return { score: state.board, tiebreak: current * 1000 + Math.max(0, 999 - state.moves) }
}

export function rollerAccuracy(data: RollerData, score: number, tiebreak: number) {
  const board = data.boards[score]
  const part = board ? Math.floor(tiebreak / 1000) / allCells(board).length : 0
  return Math.min(100, Math.floor((100 * (score + part)) / data.boards.length))
}

export const rollerMovesSchema = z
  .string()
  .regex(/^[NSEW]*$/)
  .max(600)
export const rollerMoveSchema = z.strictObject({ moves: rollerMovesSchema })
export const acceptableMoves = (moves: string, elapsedMs: number) => moves.length <= elapsedMs / MIN_MOVE_MS + 10

/** Le pedane, dalla più semplice: dopo la 3 × 3 arrivano le forme a L e i buchi. */
export const BOARDS: string[][] = [
  ['###', '###', '###'],
  ['###.', '###.', '####', '####'],
  ['######', '##..##', '######'],
  ['###...', '######', '######', '...###'],
  ['.####.', '######', '##..##', '######', '.####.'],
  ['#####..', '#####..', '##.####', '..#####', '..#####'],
]

/** Una pedana girata e specchiata: la stessa difficoltà, ma diversa ogni giorno. */
function turned(rows: string[], quarter: number, mirror: boolean): string[] {
  let grid = rows.map((r) => [...r])
  if (mirror) grid = grid.map((r) => r.reverse())
  for (let i = 0; i < quarter; i++) grid = grid[0]!.map((_, x) => grid.map((r) => r[x]!).reverse())
  return grid.map((r) => r.join(''))
}

export function generateRollerData(random: () => number = Math.random): RollerData {
  return {
    boards: BOARDS.map((shape, i) => {
      const rows = i === 0 ? shape : turned(shape, Math.floor(random() * 4), random() < 0.5)
      // Si parte da una casella dell'angolo in alto a sinistra, la prima che c'è.
      const board = { rows, start: [0, 0] as Cell }
      board.start = allCells(board)[0]!
      return board
    }),
  }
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

/** Tutte le pedane di fila, come farebbe chi gioca bene. */
export const solveAll = (data: RollerData) => data.boards.map((b) => solveBoard(b)).join('')

export function sampleRollerMoves(data: RollerData): RollerMove[] {
  const all = solveAll(data)
  const two = data.boards
    .slice(0, 2)
    .map((b) => solveBoard(b))
    .join('')
  return [{ moves: all }, { moves: two + 'E' }, { moves: solveBoard(data.boards[0]!).slice(0, 3) }, { moves: '' }]
}
