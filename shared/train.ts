import { z } from 'zod'
import { curveAccuracy, ENDLESS_LEVELS, shrink, type AccuracyCurve } from './endless.ts'

/*
 * Trenino a gettoni: una locomotiva con i suoi vagoni su una pedana a caselle, con poche mosse per arrivare
 * alla bandiera. Un gettone dà altre mosse ma aggancia un vagone, e il trenino non può passare su sé stesso.
 * Senza fine: ogni livello è una mappa più complessa; se le mosse finiscono prima della bandiera è finita.
 * Le mappe nascono a caso, ma passano tutte dal risolutore: si possono sempre finire, e mai senza gettoni.
 */

export type Dir = 'N' | 'S' | 'E' | 'W'
export type Cell = [x: number, y: number]
/**
 * Una mappa: le righe sono fatte di . vuoto, # pavimento, x cassa, o gettone, w assi che cadono dopo il passaggio,
 * b pulsante, g cancello, f bandiera. train è il trenino alla partenza (prima la locomotiva), moves le mosse date.
 */
export type TrainMap = { rows: string[]; train: Cell[]; moves: number }
export type TrainData = { maps: TrainMap[] }
/** Un livello giocato: le mosse fatte e dopo quanti millisecondi è finito (lo scrive il server). */
export type TrainRun = { path: string; ms: number }
export type TrainMove = { runs: TrainRun[] }

/** Quante mosse dà un gettone. */
export const TOKEN_MOVES = 3
/** I punti di un livello finito, più uno per ogni mossa avanzata. */
export const LEVEL_POINTS = 10
/** La mossa più veloce che il telefono permette: serve a scartare le partite impossibili. */
export const MIN_MOVE_MS = 80
export const DIRS: Dir[] = ['N', 'E', 'S', 'W']
const STEP: Record<Dir, Cell> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] }

/** La precisione: punti → percentuale. Un livello fatto bene vale circa 12 punti. Si ritocca qui. */
export const TRAIN_ACCURACY: AccuracyCurve = [
  [0, 0],
  [12, 20],
  [36, 60],
  [60, 85],
  [96, 100],
]
export const trainAccuracy = (score: number) => curveAccuracy(TRAIN_ACCURACY, score)

type LevelRules = {
  /** Quanto è grande la pedana, e quante caselle ha. */
  size: [w: number, h: number]
  cells: number
  tokens: number
  /** Quanti gettoni servono per forza. */
  need: number
  crates: number
  planks: number
  gate: boolean
  /** Le mosse che avanzano a chi trova la strada migliore. */
  spare: number
  limitMs: number
}

/** I primi livelli presentano una cosa nuova alla volta; dal decimo la mappa resta grande e cala il tempo. */
const FIRST: LevelRules[] = [
  { size: [4, 4], cells: 11, tokens: 1, need: 1, crates: 0, planks: 0, gate: false, spare: 1, limitMs: 30_000 },
  { size: [4, 5], cells: 14, tokens: 2, need: 1, crates: 1, planks: 0, gate: false, spare: 2, limitMs: 35_000 },
  { size: [5, 5], cells: 18, tokens: 2, need: 1, crates: 2, planks: 0, gate: false, spare: 2, limitMs: 40_000 },
  { size: [5, 5], cells: 19, tokens: 2, need: 1, crates: 1, planks: 3, gate: false, spare: 2, limitMs: 45_000 },
  { size: [5, 6], cells: 22, tokens: 3, need: 2, crates: 2, planks: 3, gate: false, spare: 2, limitMs: 50_000 },
  { size: [6, 6], cells: 24, tokens: 3, need: 1, crates: 2, planks: 0, gate: true, spare: 2, limitMs: 55_000 },
  { size: [6, 6], cells: 26, tokens: 3, need: 2, crates: 2, planks: 3, gate: true, spare: 2, limitMs: 60_000 },
  { size: [6, 6], cells: 27, tokens: 4, need: 2, crates: 3, planks: 4, gate: true, spare: 2, limitMs: 60_000 },
  { size: [6, 7], cells: 30, tokens: 4, need: 2, crates: 3, planks: 4, gate: true, spare: 1, limitMs: 60_000 },
]
export function rulesOf(level: number): LevelRules {
  const first = FIRST[level]
  if (first) return first
  const k = level - FIRST.length + 1
  return { ...FIRST.at(-1)!, cells: Math.min(34, 30 + k), limitMs: Math.round(shrink(60, 0.95, k, 30)) * 1000 }
}
export const TRAIN_LIMITS_MS = Array.from({ length: ENDLESS_LEVELS }, (_, i) => rulesOf(i).limitMs)

// ---------------------------------------------------------------- Le regole

export const cellKey = (x: number, y: number) => `${x},${y}`
export const tileAt = (map: TrainMap, x: number, y: number) => map.rows[y]?.[x] ?? '.'
export const allTiles = (map: TrainMap) =>
  map.rows.flatMap((row, y) => [...row].flatMap((tile, x) => (tile === '.' ? [] : [{ x, y, tile }])))

export type TrainState = {
  /** Prima la locomotiva, poi i vagoni. */
  train: Cell[]
  /** Le mosse che restano. */
  moves: number
  steps: number
  taken: ReadonlySet<string>
  fallen: ReadonlySet<string>
  open: boolean
  /** arrived: alla bandiera; empty: mosse finite; stuck: nessuna casella dove andare. */
  status: 'run' | 'arrived' | 'empty' | 'stuck'
}

export const firstState = (map: TrainMap): TrainState => ({
  train: map.train,
  moves: map.moves,
  steps: 0,
  taken: new Set(),
  fallen: new Set(),
  open: false,
  status: 'run',
})

/** Dove arriverebbe la locomotiva; null se lì non si può andare (vuoto, cassa, cancello chiuso, i propri vagoni). */
export function targetOf(map: TrainMap, state: TrainState, dir: Dir): Cell | null {
  const [hx, hy] = state.train[0]!
  const [x, y] = [hx + STEP[dir][0], hy + STEP[dir][1]]
  const tile = tileAt(map, x, y)
  if (tile === '.' || tile === 'x' || (tile === 'g' && !state.open) || state.fallen.has(cellKey(x, y))) return null
  const at = state.train.findIndex(([cx, cy]) => cx === x && cy === y)
  // L'ultimo vagone libera la sua casella mentre la locomotiva arriva; con un vagone solo sarebbe un'inversione.
  if (at >= 0 && (at !== state.train.length - 1 || at === 1)) return null
  return [x, y]
}

/** Una mossa, senza toccare lo stato di prima; null se non si può fare (e allora non costa niente). */
export function advance(map: TrainMap, before: TrainState, dir: Dir): TrainState | null {
  if (before.status !== 'run') return null
  const to = targetOf(map, before, dir)
  if (!to) return null
  const id = cellKey(...to)
  const tile = tileAt(map, ...to)
  const token = tile === 'o' && !before.taken.has(id)
  const train = [to, ...(token ? before.train : before.train.slice(0, -1))]
  const [tx, ty] = before.train.at(-1)!
  const left = !train.some(([x, y]) => x === tx && y === ty)
  const state: TrainState = {
    train,
    moves: before.moves - 1 + (token ? TOKEN_MOVES : 0),
    steps: before.steps + 1,
    taken: token ? new Set([...before.taken, id]) : before.taken,
    fallen: left && tileAt(map, tx, ty) === 'w' ? new Set([...before.fallen, cellKey(tx, ty)]) : before.fallen,
    open: before.open || tile === 'b',
    status: 'run',
  }
  if (tile === 'f') state.status = 'arrived'
  else if (state.moves === 0) state.status = 'empty'
  else if (DIRS.every((d) => !targetOf(map, state, d))) state.status = 'stuck'
  return state
}

/** Il livello rifatto mossa per mossa, fino a dove si vuole; null se una mossa non si poteva fare. */
export function replay(map: TrainMap, path: string, upTo = path.length): TrainState | null {
  let state = firstState(map)
  for (const dir of path.slice(0, upTo) as Iterable<Dir>) {
    const next = advance(map, state, dir)
    if (!next) return null
    state = next
  }
  return state
}

export const arrived = (map: TrainMap, run: TrainRun | null | undefined) => !!run && replay(map, run.path)?.status === 'arrived'

/** I punti di un livello: 10 più le mosse avanzate, solo se il trenino è arrivato. */
export function pointsOf(map: TrainMap, run: TrainRun | null | undefined) {
  const state = run && replay(map, run.path)
  return state?.status === 'arrived' ? LEVEL_POINTS + state.moves : 0
}

/** La somma dei livelli finiti di fila; a parità, il tempo avanzato. null se una mossa non si poteva fare. */
export function countTrain(data: TrainData, move: TrainMove) {
  if (move.runs.length > data.maps.length) return null
  let score = 0
  let tiebreak = 0
  let playing = true
  for (const [i, run] of move.runs.entries()) {
    const map = data.maps[i]!
    if (!replay(map, run.path)) return null
    playing &&= arrived(map, run)
    if (!playing) continue
    score += pointsOf(map, run)
    tiebreak += Math.max(0, TRAIN_LIMITS_MS[i]! - run.ms)
  }
  return { score, tiebreak }
}

/** Quanti livelli di fila sono finiti. */
export function levelsDone(data: TrainData, move: TrainMove) {
  const i = data.maps.findIndex((map, n) => !arrived(map, move.runs[n]))
  return i < 0 ? data.maps.length : i
}

export const trainRunSchema = z.strictObject({
  path: z
    .string()
    .regex(/^[NSEW]*$/)
    .max(80),
  ms: z
    .number()
    .int()
    .min(0)
    .max(Math.max(...TRAIN_LIMITS_MS)),
})
export const trainMoveSchema = z.strictObject({ runs: z.array(trainRunSchema).max(ENDLESS_LEVELS) })
export const acceptableRun = (map: TrainMap, run: TrainRun, elapsedMs: number) =>
  run.path.length <= elapsedMs / MIN_MOVE_MS + 4 && replay(map, run.path) !== null

// ---------------------------------------------------------------- Il risolutore

/** Oltre questo numero di posizioni la mappa è troppo intricata da controllare: se ne prova un'altra. */
const MAX_POSITIONS = 60_000
/** Le posizioni già viste: una tabella sola, riusata, con il numero della ricerca al posto della pulizia. */
const SLOTS = 1 << 18
const slotKey = new Int32Array(SLOTS)
const slotRun = new Int32Array(SLOTS)
let searches = 0
const foundKey = new Int32Array(MAX_POSITIONS + 8)
const foundFrom = new Int32Array(MAX_POSITIONS + 8)
const foundSteps = new Uint8Array(MAX_POSITIONS + 8)

const ones = (n: number) => {
  let count = 0
  for (let v = n; v; v &= v - 1) count++
  return count
}

/**
 * La strada che arriva alla bandiera con più mosse avanzate; null se non si può arrivare (o è troppo da cercare).
 * Cerca a onde, un passo alla volta: la stessa posizione raggiunta prima ha sempre più mosse, quindi basta la prima.
 * Una posizione sta in un numero solo: locomotiva (6 bit), verso di ogni vagone (2 bit l'uno, fino a 5),
 * gettoni presi (4), assi cadute (4), cancello aperto (1).
 */
export function solve(map: TrainMap, moves = map.moves): { path: string; left: number } | null {
  const w = Math.max(...map.rows.map((r) => r.length))
  const size = w * map.rows.length
  const delta = [-w, 1, w, -1]
  const near = new Int8Array(size * 4).fill(-1)
  const token = new Int8Array(size).fill(-1)
  const plank = new Int8Array(size).fill(-1)
  let [tokens, planks, flag, button, gate] = [0, 0, -1, -1, -1]
  for (const { x, y, tile } of allTiles(map)) {
    const i = y * w + x
    if (tile === 'x') continue
    if (tile === 'o') token[i] = tokens++
    if (tile === 'w') plank[i] = planks++
    if (tile === 'f') flag = i
    if (tile === 'b') button = i
    if (tile === 'g') gate = i
    DIRS.forEach((d, n) => {
      const tileThere = tileAt(map, x + STEP[d][0], y + STEP[d][1])
      if (tileThere !== '.' && tileThere !== 'x') near[i * 4 + n] = i + delta[n]!
    })
  }
  if (size > 64 || tokens > 4 || planks > 4 || map.train.length + tokens > 6) return null

  const run = ++searches
  const start = map.train.map(([x, y]) => y * w + x)
  let first = start[0]!
  for (let i = 1; i < start.length; i++) first |= delta.indexOf(start[i]! - start[i - 1]!) << (6 + 2 * (i - 1))
  let count = 0
  const add = (key: number, from: number, steps: number) => {
    let slot = Math.imul(key, 0x9e3779b1) >>> 14
    while (slotRun[slot] === run) {
      if (slotKey[slot] === key) return
      slot = (slot + 1) & (SLOTS - 1)
    }
    slotRun[slot] = run
    slotKey[slot] = key
    foundKey[count] = key
    foundFrom[count] = from
    foundSteps[count++] = steps
  }
  add(first, -1, 0)

  const body = new Int32Array(8)
  let best = { left: -1, from: -1, dir: 0 }
  for (let at = 0; at < count; at++) {
    if (count > MAX_POSITIONS) return null
    const key = foundKey[at]!
    const head = key & 63
    const turns = (key >> 6) & 1023
    const taken = (key >> 16) & 15
    const fallen = (key >> 20) & 15
    const open = (key >> 24) & 1
    const length = start.length + ones(taken)
    const left = moves + TOKEN_MOVES * ones(taken) - foundSteps[at]!
    body[0] = head
    for (let i = 1; i < length; i++) body[i] = body[i - 1]! + delta[(turns >> (2 * (i - 1))) & 3]!
    const tail = body[length - 1]!
    for (let d = 0; d < 4; d++) {
      const to = near[head * 4 + d]!
      if (to < 0 || (to === gate && !open) || (plank[to]! >= 0 && (fallen >> plank[to]!) & 1)) continue
      let hit = false
      for (let i = 1; i < length; i++) if (body[i] === to && (i < length - 1 || i === 1)) hit = true
      if (hit) continue
      const grows = token[to]! >= 0 && !((taken >> token[to]!) & 1)
      const after = left - 1 + (grows ? TOKEN_MOVES : 0)
      if (to === flag) {
        if (after > best.left) best = { left: after, from: at, dir: d }
        continue
      }
      if (after === 0) continue
      const cars = length + (grows ? 1 : 0)
      const nextTurns = (((d + 2) & 3) | (turns << 2)) & ((1 << (2 * (cars - 1))) - 1)
      const nextFallen = !grows && plank[tail]! >= 0 && tail !== to ? fallen | (1 << plank[tail]!) : fallen
      const nextTaken = grows ? taken | (1 << token[to]!) : taken
      add(to | (nextTurns << 6) | (nextTaken << 16) | (nextFallen << 20) | ((open || to === button ? 1 : 0) << 24), at, foundSteps[at]! + 1)
    }
  }
  if (best.from < 0) return null
  // La strada si rilegge all'indietro: dopo ogni passo il primo vagone sta dalla parte da cui si è venuti.
  let path = DIRS[best.dir]!
  for (let at = best.from; foundFrom[at]! >= 0; at = foundFrom[at]!) path = (DIRS[(((foundKey[at]! >> 6) & 3) + 2) & 3]! + path) as Dir
  return { path, left: best.left }
}

// ---------------------------------------------------------------- Le mappe

type Random = () => number
const pick = <T>(random: Random, list: readonly T[]): T => list[Math.floor(random() * list.length)]!

/** Una pedana a caso: rettangoli e corridoi attaccati uno all'altro, finché ci sono abbastanza caselle. */
function shapeOf({ size: [w, h], cells }: LevelRules, random: Random): string[][] {
  const grid = Array.from({ length: h }, () => Array.from({ length: w }, () => '.'))
  const list: Cell[] = [[Math.floor(random() * w), Math.floor(random() * h)]]
  grid[list[0]![1]]![list[0]![0]] = '#'
  while (list.length < cells) {
    const [cx, cy] = pick(random, list)
    const corridor = random() < 0.45
    const across = random() < 0.5
    const rw = corridor ? (across ? 3 : 1) : 2
    const rh = corridor ? (across ? 1 : 3) : 2
    const x0 = cx - Math.floor(random() * rw)
    const y0 = cy - Math.floor(random() * rh)
    for (let y = Math.max(0, y0); y < Math.min(h, y0 + rh); y++)
      for (let x = Math.max(0, x0); x < Math.min(w, x0 + rw); x++)
        if (grid[y]![x] === '.') {
          grid[y]![x] = '#'
          list.push([x, y])
        }
  }
  return grid
}

/** Le distanze da una casella, camminando sul pavimento e senza passare da blocked. */
function distances(grid: string[][], [sx, sy]: Cell, blocked?: Cell) {
  const dist = new Map([[cellKey(sx, sy), 0]])
  const queue: Cell[] = [[sx, sy]]
  for (const [x, y] of queue)
    for (const dir of DIRS) {
      const [nx, ny] = [x + STEP[dir][0], y + STEP[dir][1]]
      const id = cellKey(nx, ny)
      if (dist.has(id) || (grid[ny]?.[nx] ?? '.') === '.' || grid[ny]![nx] === 'x') continue
      if (blocked && blocked[0] === nx && blocked[1] === ny) continue
      dist.set(id, dist.get(cellKey(x, y))! + 1)
      queue.push([nx, ny])
    }
  return dist
}

/** Un tentativo: la pedana con tutte le sue cose, non ancora controllata. null se non è venuta bene. */
function attempt(rules: LevelRules, random: Random): { map: TrainMap; direct: number } | null {
  const grid = shapeOf(rules, random)
  const floor = () => grid.flatMap((row, y) => row.flatMap((t, x) => (t === '#' ? [[x, y] as Cell] : [])))
  const put = (cells: Cell[], tile: string) => {
    const i = Math.floor(random() * cells.length)
    const [cell] = cells.splice(i, 1)
    if (cell) grid[cell[1]]![cell[0]] = tile
    return cell ?? null
  }
  for (let i = 0; i < rules.crates; i++) put(floor(), 'x')

  // La partenza: da una casella a caso alla più lontana, e da lì di nuovo alla più lontana (una bandiera distante).
  const reach = distances(grid, pick(random, floor()))
  if (reach.size < floor().length) return null
  const farthest = (dist: Map<string, number>) => {
    const max = Math.max(...dist.values())
    const ids = [...dist].filter(([, d]) => d >= max - 1).map(([id]) => id)
    return pick(random, ids).split(',').map(Number) as Cell
  }
  const head = farthest(reach)
  const flag = farthest(distances(grid, head))
  const toFlag = distances(grid, flag)
  const direct = toFlag.get(cellKey(...head))!
  // Il primo vagone sta dietro, cioè dove la bandiera è più lontana.
  const behind = DIRS.map((d) => [head[0] + STEP[d][0], head[1] + STEP[d][1]] as Cell)
    .filter((c) => (toFlag.get(cellKey(...c)) ?? -1) > direct)
    .at(0)
  if (!behind || direct < 4) return null
  grid[flag[1]]![flag[0]] = 'f'

  const isTrain = ([x, y]: Cell) => (x === head[0] && y === head[1]) || (x === behind[0] && y === behind[1])
  const free = () => floor().filter((c) => !isTrain(c))
  if (rules.gate) {
    // Il cancello sta dove si passa per forza; il pulsante dalla parte della partenza, fuori dalla strada dritta.
    const choke = free().filter((c) => !distances(grid, head, c).has(cellKey(...flag)) && distances(grid, head).get(cellKey(...c))! >= 2)
    const gate = put(choke, 'g')
    if (!gate) return null
    const before = distances(grid, head, gate)
    const sides = free().filter((c) => {
      const d = before.get(cellKey(...c))
      return d !== undefined && d >= 2 && d + toFlag.get(cellKey(...c))! > direct
    })
    if (!put(sides, 'b')) return null
  }
  for (let i = 0; i < rules.tokens; i++) if (!put(free(), 'o')) return null
  for (let i = 0; i < rules.planks; i++) {
    // Le assi servono dove si può passare da una parte all'altra, non in fondo a un vicolo.
    const links = free().filter(([x, y]) => DIRS.filter((d) => !'.x'.includes(grid[y + STEP[d][1]]?.[x + STEP[d][0]] ?? '.')).length >= 2)
    if (!put(links, 'w')) return null
  }
  return { map: { rows: grid.map((r) => r.join('')), train: [head, behind], moves: 0 }, direct }
}

/** Toglie le righe e le colonne vuote intorno. */
function trimmed(map: TrainMap): TrainMap {
  const tiles = allTiles(map)
  const [x0, x1] = [Math.min(...tiles.map((t) => t.x)), Math.max(...tiles.map((t) => t.x))]
  const [y0, y1] = [Math.min(...tiles.map((t) => t.y)), Math.max(...tiles.map((t) => t.y))]
  return {
    ...map,
    rows: map.rows.slice(y0, y1 + 1).map((r) => r.slice(x0, x1 + 1)),
    train: map.train.map(([x, y]) => [x - x0, y - y0] as Cell),
  }
}

/**
 * La mappa di un livello. Le mosse date sono sempre meno della strada dritta, così almeno "need" gettoni servono
 * per forza; e si ritoccano finché la strada migliore ne avanza proprio "spare".
 */
export function generateMap(level: number, random: Random = Math.random): TrainMap {
  const rules = rulesOf(level)
  for (let tries = 0; ; tries++) {
    // Dopo tanti tentativi ci si accontenta di una mappa che si può finire con un gettone.
    const picky = tries < 400
    const made = attempt(rules, random)
    if (!made) continue
    const most = made.direct - 1 - TOKEN_MOVES * ((picky ? rules.need : 1) - 1)
    if (most < 2) continue
    const first = solve(made.map, most)
    if (!first || first.left < rules.spare) continue
    const moves = most - (first.left - rules.spare)
    if (moves < 2) continue
    const best = moves === most ? first : solve(made.map, moves)
    if (!best || best.left !== rules.spare) continue
    // Dal secondo livello la strada giusta non è mai quella dritta: con un gettone solo il giro non ci starebbe.
    if (picky && rules.tokens > 1 && best.path.length < made.direct + 2) continue
    return trimmed({ ...made.map, moves })
  }
}

export const generateTrainData = (random: Random = Math.random): TrainData => ({
  maps: TRAIN_LIMITS_MS.map((_, i) => generateMap(i, random)),
})

/** Una partita giocata bene per un certo numero di livelli, poi due passi e basta. */
export function playTrain(data: TrainData, levels: number, ms = 12_000): TrainMove {
  const runs = data.maps.slice(0, levels).map((map) => ({ path: solve(map)!.path, ms }))
  const next = data.maps[levels]
  if (next) runs.push({ path: solve(next)!.path.slice(0, 2), ms: 5_000 })
  return { runs: [...runs, ...data.maps.slice(runs.length).map((_, i) => ({ path: '', ms: TRAIN_LIMITS_MS[runs.length + i]! }))] }
}

export const sampleTrainMoves = (data: TrainData): TrainMove[] => [5, 3, 2, 1, 0].map((n) => playTrain(data, n))
