import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * Conquista la pista: fuori da casa propria si lascia una scia; tornando a casa si conquista tutto quello che si è chiuso
 * dentro. Un nemico che tocca la scia la spezza e costa un cuore. Con abbastanza pista si passa all'arena dopo.
 * Il tempo va a scatti uguali (TICK_MS): con gli stessi comandi la partita viene identica sul telefono e sul server. Per
 * questo si usano solo le quattro operazioni e la radice, che danno gli stessi numeri dappertutto.
 *
 * La pista è una griglia di quadretti da CELL. x va verso destra e y verso chi guarda, dall'angolo in fondo a sinistra.
 */

export const TICKS_PER_SECOND = 60
export const TICK_MS = 1000 / TICKS_PER_SECOND
const DT = 1 / TICKS_PER_SECOND

export const CELL = 0.25
export const COLS = 44
export const ROWS = 76
export const WIDE = COLS * CELL
export const LONG = ROWS * CELL
/** Cosa c'è in un quadretto. */
export const FREE = 0
export const LAND = 1
export const TRAIL = 2
export const VOID = 3

/** La pallina rimbalza; l'ape va sulla scia; l'autoscontro prende la mira e carica dritto. */
export type FoeKind = 'pallina' | 'ape' | 'auto'
export type Spot = [x: number, y: number]
export type Arena = {
  /** Quale delle forme di SHAPES. */
  shape: number
  start: Spot
  /** dir: verso dove va all'inizio, in passi di WAYS. */
  foes: [kind: FoeKind, x: number, y: number, dir: number][]
  coins: Spot[]
  /** Moltiplicano i punti della conquista che li chiude dentro. */
  stars: [x: number, y: number, times: number][]
  /** Quanto corrono i nemici. */
  pace: number
}
export type ConquestData = { arenas: Arena[] }

/** Le direzioni che si possono scegliere, e i passi con cui ci si gira. */
export const WAYS = 48
const FINE = 5
const TURNS = WAYS * FINE
/** Il comando per fermarsi: vale appena si è a casa. */
export const REST = WAYS
/** Arrotondati, perché seno e coseno possono cambiare di un niente da un telefono all'altro. */
const HEADINGS = Array.from({ length: TURNS }, (_, i): Spot => {
  const a = (i / TURNS) * Math.PI * 2
  return [Math.round(Math.cos(a) * 4096) / 4096, Math.round(Math.sin(a) * 4096) / 4096]
})
export const headingOf = (head: number) => HEADINGS[head]!
/** La direzione più vicina a quella di uno spostamento. */
export const wayOf = (dx: number, dy: number) => Math.round((Math.atan2(dy, dx) / (Math.PI * 2)) * WAYS + WAYS) % WAYS

export const SPEED = 5.4
/** Di quanto si gira a ogni scatto: mezzo giro in un quarto di secondo. */
const TURN = 8
/** Quanto è larga la scia (metà), e quanto è grande chi gioca. */
export const TRAIL_R = 0.3
export const BODY = 0.42
export const FOE_R: Record<FoeKind, number> = { pallina: 0.45, ape: 0.4, auto: 0.5 }
const FOE_SPEED: Record<FoeKind, number> = { pallina: 3.9, ape: 2.4, auto: 11 }
/** L'autoscontro: quanti scatti riposa e per quanti prende la mira. */
export const DODGEM = { rest: 80, aim: 45 }
const HOME_R = 1.7

export const HEARTS = 3
/** Che parte della pista serve per passare all'arena dopo. */
export const GOAL = 0.6
export const POINTS = { coin: 30, cage: 100, arena: 250 }
/** Quanti scatti si guarda la pista conquistata prima della prossima. */
export const PAUSE = 100
export const CONQUEST_LIMIT_MS = 600_000
const LAST_TICK = CONQUEST_LIMIT_MS / TICK_MS - 600

/** La precisione dai punti: soglie da ritoccare quando si vedranno partite vere. */
export const CONQUEST_ACCURACY: AccuracyCurve = [
  [0, 0],
  [600, 20],
  [2_000, 50],
  [5_000, 80],
  [11_000, 100],
]
export const conquestAccuracy = (score: number) => curveAccuracy(CONQUEST_ACCURACY, score)

// ---------------------------------------------------------------- Le forme

/** Dove NON c'è pista, con u e v da −1 a 1. */
const SHAPES: ((u: number, v: number) => boolean)[] = [
  () => false,
  // Una croce larga.
  (u, v) => Math.abs(u) > 0.62 && Math.abs(v) > 0.7,
  // Stretta in mezzo.
  (u, v) => Math.abs(u) > 0.62 + Math.abs(v) * 0.9,
  // Un buco in mezzo.
  (u, v) => u * u * 9 + v * v * 14 < 1,
  // Un rombo dai fianchi larghi.
  (u, v) => Math.abs(u) + Math.abs(v) > 1.55,
  // Due buchi.
  (u, v) =>
    (u + 0.42) * (u + 0.42) * 22 + (v + 0.38) * (v + 0.38) * 40 < 1 || (u - 0.42) * (u - 0.42) * 22 + (v - 0.38) * (v - 0.38) * 40 < 1,
]
export const SHAPE_COUNT = SHAPES.length
const ROUND = 2
const known = new Map<number, Uint8Array>()
/** La pista vuota: FREE dove si cammina, VOID dove no. Gli angoli sono tondi. */
export function floorOf(shape: number) {
  const ready = known.get(shape)
  if (ready) return ready
  const cells = new Uint8Array(COLS * ROWS)
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      const [x, y] = [(c + 0.5) * CELL, (r + 0.5) * CELL]
      const [ex, ey] = [Math.max(0, ROUND - Math.min(x, WIDE - x)), Math.max(0, ROUND - Math.min(y, LONG - y))]
      const out = ex * ex + ey * ey > ROUND * ROUND || SHAPES[shape]!((x / WIDE) * 2 - 1, (y / LONG) * 2 - 1)
      cells[r * COLS + c] = out ? VOID : FREE
    }
  known.set(shape, cells)
  return cells
}
const cellAt = (cells: Uint8Array, x: number, y: number) =>
  x < 0 || y < 0 || x >= WIDE || y >= LONG ? VOID : cells[Math.floor(y / CELL) * COLS + Math.floor(x / CELL)]!

/** Passa per i quadretti con il centro entro r da un punto; si ferma se visit dice di sì. */
function around(x: number, y: number, r: number, visit: (i: number) => boolean | void) {
  const [c0, c1] = [Math.max(0, Math.floor((x - r) / CELL)), Math.min(COLS - 1, Math.floor((x + r) / CELL))]
  const [r0, r1] = [Math.max(0, Math.floor((y - r) / CELL)), Math.min(ROWS - 1, Math.floor((y + r) / CELL))]
  for (let row = r0; row <= r1; row++)
    for (let col = c0; col <= c1; col++) {
      const [dx, dy] = [(col + 0.5) * CELL - x, (row + 0.5) * CELL - y]
      if (dx * dx + dy * dy <= r * r && visit(row * COLS + col)) return true
    }
  return false
}

// ---------------------------------------------------------------- La partita

export type Foe = {
  kind: FoeKind
  x: number
  y: number
  vx: number
  vy: number
  /** Per l'autoscontro: 0 riposa, 1 prende la mira, 2 carica. wait: gli scatti che mancano. */
  mode: 0 | 1 | 2
  wait: number
  caged: boolean
}
/** Quello che è appena successo: serve ai suoni e alle scritte. */
export type Happening =
  | { what: 'fuori' }
  | { what: 'presa'; points: number; coins: number; cages: number; times: number; share: number }
  | { what: 'taglio'; x: number; y: number; foe: number }
  | { what: 'arena'; swept: boolean }
  | { what: 'carica'; foe: number }

export type World = {
  tick: number
  /** Da quanti scatti si è in quest'arena. */
  age: number
  arena: number
  cells: Uint8Array
  /** Cambia ogni volta che cambia il territorio: chi disegna sa quando rifare la pista. */
  version: number
  x: number
  y: number
  head: number
  want: number
  moving: boolean
  resting: boolean
  home: boolean
  /** L'ultimo punto di casa toccato: lì si ritorna quando la scia si spezza. */
  exit: Spot
  foes: Foe[]
  /** Quali gettoni e stelle ci sono ancora. */
  coins: boolean[]
  stars: boolean[]
  owned: number
  total: number
  points: number
  hearts: number
  /** Gli scatti che mancano alla prossima arena; 0: si gioca. */
  pause: number
  over: boolean
  news: Happening[]
}

function enter(data: ConquestData, w: World, n: number) {
  const { shape, start, foes, coins, stars } = data.arenas[n]!
  w.arena = n
  w.age = 0
  w.cells = floorOf(shape).slice()
  w.total = w.cells.reduce((sum, c) => sum + (c === FREE ? 1 : 0), 0)
  w.owned = 0
  around(...start, HOME_R, (i) => {
    if (w.cells[i] === FREE) {
      w.cells[i] = LAND
      w.owned++
    }
  })
  ;[w.x, w.y] = start
  w.exit = [...start]
  w.head = w.want * FINE
  w.moving = w.resting = false
  w.home = true
  w.foes = foes.map(([kind, x, y, dir], i) => {
    const [dx, dy] = HEADINGS[dir * FINE]!
    return { kind, x, y, vx: dx, vy: dy, mode: 0, wait: DODGEM.rest + i * 25, caged: false }
  })
  w.coins = coins.map(() => true)
  w.stars = stars.map(() => true)
  w.version++
}

export function begin(data: ConquestData): World {
  const w: World = {
    tick: 0,
    age: 0,
    arena: 0,
    cells: new Uint8Array(0),
    version: 0,
    x: 0,
    y: 0,
    head: 0,
    want: (WAYS * 3) / 4,
    moving: false,
    resting: false,
    home: true,
    exit: [0, 0],
    foes: [],
    coins: [],
    stars: [],
    owned: 0,
    total: 1,
    points: 0,
    hearts: HEARTS,
    pause: 0,
    over: false,
    news: [],
  }
  enter(data, w, 0)
  return w
}
export const copyOf = (w: World): World => ({
  ...w,
  cells: w.cells.slice(),
  foes: w.foes.map((f) => ({ ...f })),
  coins: [...w.coins],
  stars: [...w.stars],
  news: [],
})

const group = new Int16Array(COLS * ROWS)
const stack = new Int32Array(COLS * ROWS)
/**
 * La scia si è chiusa: diventa casa, con tutto quello che ha separato dal resto. Il resto è il pezzo di pista libera più
 * grande fra quelli che arrivano al bordo; gli altri pezzi sono presi. Dà quanti quadretti si sono guadagnati.
 */
function enclose(cells: Uint8Array) {
  let won = 0
  for (let i = 0; i < cells.length; i++)
    if (cells[i] === TRAIL) {
      cells[i] = LAND
      won++
    }
  group.fill(0)
  const pieces: { size: number; edge: boolean }[] = []
  for (let from = 0; from < cells.length; from++) {
    if (cells[from] !== FREE || group[from]) continue
    const piece = { size: 0, edge: false }
    pieces.push(piece)
    let top = 0
    stack[top++] = from
    group[from] = pieces.length
    while (top) {
      const i = stack[--top]!
      piece.size++
      const c = i % COLS
      const r = (i - c) / COLS
      for (let side = 0; side < 4; side++) {
        const [nc, nr] = [c + (side === 0 ? 1 : side === 1 ? -1 : 0), r + (side === 2 ? 1 : side === 3 ? -1 : 0)]
        const next = nr * COLS + nc
        if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) piece.edge = true
        else if (cells[next] === FREE && !group[next]) {
          group[next] = pieces.length
          stack[top++] = next
        }
      }
    }
  }
  if (pieces.length < 2) return won
  const rank = (p: { size: number; edge: boolean }) => p.size + (p.edge ? COLS * ROWS : 0)
  const rest = pieces.reduce((best, p, i) => (rank(p) > rank(pieces[best]!) ? i : best), 0) + 1
  for (let i = 0; i < cells.length; i++)
    if (cells[i] === FREE && group[i] !== rest) {
      cells[i] = LAND
      won++
    }
  return won
}

/** I punti di una conquista: 10 per ogni centesimo di pista, e un premio che cresce con la grandezza del giro. */
export const landPoints = (share: number) => Math.round(share * 1_000 + share * share * 2_500)

function claim(data: ConquestData, w: World) {
  const { coins, stars } = data.arenas[w.arena]!
  const won = enclose(w.cells)
  w.owned += won
  w.version++
  const mine = (x: number, y: number) => cellAt(w.cells, x, y) === LAND
  const news = { what: 'presa' as const, points: 0, coins: 0, cages: 0, times: 1, share: won / w.total }
  coins.forEach(([x, y], i) => {
    if (w.coins[i] && mine(x, y)) {
      w.coins[i] = false
      news.coins++
    }
  })
  stars.forEach(([x, y, times], i) => {
    if (w.stars[i] && mine(x, y)) {
      w.stars[i] = false
      news.times *= times
    }
  })
  for (const foe of w.foes)
    if (!foe.caged && mine(foe.x, foe.y)) {
      foe.caged = true
      news.cages++
    }
  news.points = (landPoints(news.share) + news.coins * POINTS.coin + news.cages * POINTS.cage) * news.times
  w.points += news.points
  w.news.push(news)
  const swept = w.foes.every((f) => f.caged)
  if (swept || w.owned >= GOAL * w.total) {
    w.points += POINTS.arena
    w.pause = PAUSE
    w.news.push({ what: 'arena', swept })
  }
}

/** Sposta un nemico; torna indietro su un lato se di là c'è casa o il vuoto. Dà se ha urtato. */
function push(cells: Uint8Array, foe: Foe, speed: number) {
  const reach = FOE_R[foe.kind] * 0.8
  const solid = (x: number, y: number) => {
    const c = cellAt(cells, x, y)
    return c === VOID || c === LAND
  }
  let hit = false
  const nx = foe.x + foe.vx * speed * DT
  if (solid(nx + (foe.vx > 0 ? reach : -reach), foe.y)) {
    foe.vx = -foe.vx
    hit = true
  } else foe.x = nx
  const ny = foe.y + foe.vy * speed * DT
  if (solid(foe.x, ny + (foe.vy > 0 ? reach : -reach))) {
    foe.vy = -foe.vy
    hit = true
  } else foe.y = ny
  return hit
}

function moveFoe(w: World, foe: Foe, n: number, pace: number) {
  const speed = FOE_SPEED[foe.kind] * pace
  if (foe.kind === 'pallina') {
    push(w.cells, foe, speed)
    return
  }
  if (foe.kind === 'ape') {
    // Il punto della scia più vicino; se non c'è scia, gira per conto suo.
    let [best, tx, ty] = [Infinity, 0, 0]
    if (!w.home)
      for (let i = 0; i < w.cells.length; i++)
        if (w.cells[i] === TRAIL) {
          const c = i % COLS
          const [x, y] = [(c + 0.5) * CELL, ((i - c) / COLS + 0.5) * CELL]
          const d = (x - foe.x) * (x - foe.x) + (y - foe.y) * (y - foe.y)
          if (d < best) [best, tx, ty] = [d, x, y]
        }
    if (best < Infinity) {
      const far = Math.sqrt(best) + 1e-6
      foe.vx += ((tx - foe.x) / far - foe.vx) * 0.12
      foe.vy += ((ty - foe.y) / far - foe.vy) * 0.12
      push(w.cells, foe, speed)
    } else {
      const long = Math.sqrt(foe.vx * foe.vx + foe.vy * foe.vy)
      if (long > 0.05) {
        foe.vx /= long
        foe.vy /= long
      } else foe.vx = 1
      push(w.cells, foe, speed * 0.55)
    }
    return
  }
  if (foe.mode === 2) {
    if (push(w.cells, foe, speed)) {
      foe.mode = 0
      foe.wait = Math.round(DODGEM.rest / pace)
    }
    return
  }
  // Sta fermo finché non vede uscire qualcuno.
  if (w.home && foe.mode === 0) return
  if (--foe.wait > 0) return
  if (foe.mode === 0) {
    const [dx, dy] = [w.x - foe.x, w.y - foe.y]
    const far = Math.sqrt(dx * dx + dy * dy) + 1e-6
    foe.vx = dx / far
    foe.vy = dy / far
    foe.mode = 1
    foe.wait = DODGEM.aim
    w.news.push({ what: 'carica', foe: n })
  } else foe.mode = 2
}

function cut(w: World, foe: number, x: number, y: number) {
  for (let i = 0; i < w.cells.length; i++) if (w.cells[i] === TRAIL) w.cells[i] = FREE
  ;[w.x, w.y] = w.exit
  w.home = true
  w.moving = w.resting = false
  w.hearts--
  w.news.push({ what: 'taglio', x, y, foe })
  if (w.hearts <= 0) w.over = true
}

/** I nemici accelerano a ogni arena, e anche se si resta tanto nella stessa. */
const paceAt = (pace: number, age: number) => pace * (1 + Math.max(0, age - 15 * TICKS_PER_SECOND) * 0.00012)

/** Uno scatto della partita: cambia w. command è una direzione, REST o niente. */
export function step(data: ConquestData, w: World, command: number | null) {
  w.news = []
  w.tick++
  if (w.tick >= LAST_TICK) w.over = true
  if (w.pause > 0) {
    if (--w.pause === 0) {
      if (w.arena + 1 < data.arenas.length) enter(data, w, w.arena + 1)
      else w.over = true
    }
    return
  }
  w.age++
  if (command === REST) w.resting = true
  else if (command !== null) {
    w.want = command
    w.resting = false
    if (!w.moving) w.head = command * FINE
    w.moving = true
  }
  if (w.resting && w.home) w.moving = false

  if (w.moving) {
    const off = ((w.want * FINE - w.head + TURNS * 1.5) % TURNS) - TURNS / 2
    w.head = (w.head + Math.max(-TURN, Math.min(TURN, off)) + TURNS) % TURNS
    const [dx, dy] = HEADINGS[w.head]!
    const reach = TRAIL_R - 0.05
    const nx = w.x + dx * SPEED * DT
    if (cellAt(w.cells, nx + (dx > 0 ? reach : -reach), w.y) !== VOID) w.x = nx
    const ny = w.y + dy * SPEED * DT
    if (cellAt(w.cells, w.x, ny + (dy > 0 ? reach : -reach)) !== VOID) w.y = ny

    if (cellAt(w.cells, w.x, w.y) === LAND) {
      if (!w.home) {
        w.home = true
        claim(data, w)
        if (w.pause) return
      }
      w.exit = [w.x, w.y]
    } else {
      if (w.home) w.news.push({ what: 'fuori' })
      w.home = false
      around(w.x, w.y, TRAIL_R, (i) => {
        if (w.cells[i] === FREE) w.cells[i] = TRAIL
      })
    }
  }

  const pace = paceAt(data.arenas[w.arena]!.pace, w.age)
  for (const [n, foe] of w.foes.entries()) {
    if (foe.caged) continue
    moveFoe(w, foe, n, pace)
    if (w.home) continue
    const [dx, dy, near] = [foe.x - w.x, foe.y - w.y, FOE_R[foe.kind] + BODY * 0.8]
    const touched = dx * dx + dy * dy < near * near || around(foe.x, foe.y, FOE_R[foe.kind], (i) => w.cells[i] === TRAIL)
    if (touched) return cut(w, n, foe.x, foe.y)
  }
}

// ---------------------------------------------------------------- I comandi

/** Ogni comando sono due lettere: gli scatti dal comando prima (0–63) e il comando. WAIT allunga l'attesa e basta. */
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'
const WAIT = 63
export const MAX_LETTERS = 9_000
export const conquestMoveSchema = z.strictObject({
  turns: z
    .string()
    .max(MAX_LETTERS)
    .regex(/^([A-Za-z0-9_-][A-Za-z0-9_-])*$/),
})
export type ConquestMove = z.infer<typeof conquestMoveSchema>

/** Aggiunge un comando dato after scatti dopo quello prima. */
export function written(turns: string, after: number, command: number) {
  let out = turns
  let left = after
  for (; left > 63; left -= 63) out += LETTERS[63]! + LETTERS[WAIT]!
  return out + LETTERS[left]! + LETTERS[command]!
}
/** I comandi con lo scatto a cui sono dati; null se ce n'è uno che non esiste. */
function readTurns(turns: string) {
  const out: [tick: number, command: number][] = []
  let tick = 0
  for (let i = 0; i < turns.length; i += 2) {
    tick += LETTERS.indexOf(turns[i]!)
    const command = LETTERS.indexOf(turns[i + 1]!)
    if (command === WAIT) continue
    if (command > REST) return null
    // Due comandi nello stesso scatto non li può dare nessuno.
    if (out.at(-1)?.[0] === tick) return null
    out.push([tick, command])
  }
  return out
}

/** La partita intera; each vede il mondo dopo ogni scatto. null se i comandi non tornano. */
export function replay(data: ConquestData, { turns }: ConquestMove, each?: (w: World) => void) {
  const commands = readTurns(turns)
  if (!commands) return null
  const w = begin(data)
  let next = 0
  // Finiti i comandi, chi è a casa ci resta: non succede più niente.
  while (!w.over && (next < commands.length || w.moving || w.pause)) {
    const command = commands[next]?.[0] === w.tick ? commands[next++]![1] : null
    step(data, w, command)
    each?.(w)
  }
  return w
}
export function countConquest(data: ConquestData, move: ConquestMove) {
  const end = replay(data, move)
  return end && { score: end.points, tiebreak: 0 }
}
/** Il tempo lo conta il server: nessuno può essere già arrivato fin lì se non è ancora passato. */
export function acceptableConquest(data: ConquestData, move: ConquestMove, elapsedMs: number) {
  const end = replay(data, move)
  return !!end && end.tick * TICK_MS <= elapsedMs + 300
}

// ---------------------------------------------------------------- Le arene del giorno

type Random = () => number
/** I nemici delle prime arene, poi uno in più ogni due. */
const CREWS: FoeKind[][] = [
  ['pallina', 'pallina'],
  ['pallina', 'pallina', 'ape'],
  ['pallina', 'pallina', 'auto'],
  ['pallina', 'pallina', 'ape', 'auto'],
  ['pallina', 'pallina', 'pallina', 'ape', 'ape'],
  ['pallina', 'pallina', 'pallina', 'ape', 'auto'],
]
const MORE: FoeKind[] = ['pallina', 'ape', 'auto']
const crewOf = (n: number) =>
  CREWS[n] ?? [...CREWS.at(-1)!, ...Array.from({ length: Math.min(4, Math.floor((n - 4) / 2)) }, (_, i) => MORE[i % 3]!)]
const ARENAS = 24
const round2 = (n: number) => Math.round(n * 100) / 100

export function generateConquestData(random: Random = Math.random): ConquestData {
  let shape = 0
  const arenas = Array.from({ length: ARENAS }, (_, n): Arena => {
    if (n) {
      const others = SHAPES.map((_, i) => i).filter((i) => i !== shape)
      shape = others[Math.floor(random() * others.length)]!
    }
    const floor = floorOf(shape)
    const open = (x: number, y: number, r: number) => cellAt(floor, x, y) === FREE && !around(x, y, r, (i) => floor[i] === VOID)
    const taken: Spot[] = []
    /** Un posto libero, lontano almeno così da casa e un po' da tutto il resto. */
    const place = (home: number, apart: number): Spot => {
      for (let tries = 0; ; tries++) {
        const [x, y] = [round2(1 + random() * (WIDE - 2)), round2(1 + random() * (LONG - 2))]
        const ease = Math.max(0.4, 1 - tries / 150)
        const clear = ([px, py]: Spot, r: number) => (px - x) * (px - x) + (py - y) * (py - y) > r * r * ease * ease
        if (open(x, y, 0.7) && clear(start, home) && taken.every((t) => clear(t, apart))) {
          taken.push([x, y])
          return [x, y]
        }
      }
    }
    let start: Spot = [WIDE / 2, LONG * 0.72]
    if (n)
      do start = [round2(2.5 + random() * (WIDE - 5)), round2(LONG * 0.5 + random() * (LONG * 0.5 - 2.5))]
      while (!open(...start, HOME_R))
    const stars: Arena['stars'] = [[...place(6, 1), n >= 2 && random() < 0.4 ? 3 : 2]]
    const coins = Array.from({ length: 5 }, () => place(3, 2))
    const foes = crewOf(n).map((kind): Arena['foes'][number] => {
      const [x, y] = place(5, 1.5)
      // Mai dritti: un nemico che va su e giù sulla stessa riga non dice niente.
      const dir = Math.floor(random() * 4) * 12 + 3 + Math.floor(random() * 7)
      return [kind, x, y, dir]
    })
    return { shape, start, foes, coins, stars, pace: round2(Math.min(1.8, 1 + n * 0.07)) }
  })
  return { arenas }
}

// ---------------------------------------------------------------- Chi gioca da solo

export type Hand = {
  /** Quante volte parte senza aver guardato bene i nemici. */
  slip: number
  /** Quanto sono larghi i suoi giri, in metri. */
  reach: number
  /** Quanti scatti sta a casa a pensare. */
  think: number
}
const CAREFUL: Hand = { slip: 0, reach: 5, think: 10 }

/** Il comando per andare verso il prossimo punto del giro; null se il giro è finito. */
function steer(w: World, route: Spot[]) {
  while (route.length) {
    const [x, y] = route[0]!
    if (Math.abs(x - w.x) < 0.5 && Math.abs(y - w.y) < 0.5) route.shift()
    else return wayOf(x - w.x, y - w.y)
  }
  return null
}
const LONGEST_TRIP = 420

/** Una partita di qualcuno che prova dei giri a mente e sceglie il migliore. Serve per le prove. */
export function playConquest(data: ConquestData, points = Infinity, hand: Hand = CAREFUL, random: Random = Math.random): ConquestMove {
  const w = begin(data)
  let turns = ''
  let last = 0
  let route: Spot[] = []
  let ready = 0
  let idle = 0
  let since = 0
  while (!w.over && (w.points < points || w.moving) && turns.length < MAX_LETTERS - 60 && idle < 40) {
    let command: number | null = null
    if (w.pause) ready = w.tick + 30
    else if (w.home && !w.moving && w.tick >= ready) {
      let best = -Infinity
      route = []
      const careless = random() < hand.slip
      for (let k = 0; k < (careless ? 1 : 14); k++) {
        const [ax, ay] = headingOf(Math.floor(random() * TURNS))
        const out = 1.5 + random() * hand.reach
        const side = (1 + random() * hand.reach) * (random() < 0.5 ? 1 : -1)
        const near = ([x, y]: Spot): Spot => [Math.max(0.4, Math.min(WIDE - 0.4, x)), Math.max(0.4, Math.min(LONG - 0.4, y))]
        // Si esce dal bordo di casa da quella parte.
        let [hx, hy]: Spot = [w.x, w.y]
        while (cellAt(w.cells, hx + ax * 0.3, hy + ay * 0.3) === LAND) [hx, hy] = [hx + ax * 0.3, hy + ay * 0.3]
        const a = near([hx + ax * out, hy + ay * out])
        const b = near([a[0] - ay * side, a[1] + ax * side])
        const trip: Spot[] = [[hx, hy], a, b, near([hx - ay * side * 0.5, hy + ax * side * 0.5]), [w.x, w.y]]
        const mind = copyOf(w)
        const left = trip.map((p): Spot => [...p])
        let [gain, was, long] = [0, false, 0]
        for (; long < LONGEST_TRIP; long++) {
          step(data, mind, steer(mind, left))
          was ||= !mind.home
          if (mind.news.some((n) => n.what === 'taglio')) {
            gain = careless ? 0 : -Infinity
            break
          }
          if (was && mind.home) {
            gain = mind.points - w.points
            break
          }
          if (!left.length) break
        }
        const worth = gain / (long + 40)
        if (gain > 0 || careless ? worth > best : false) {
          best = worth
          route = trip
        }
      }
      if (!route.length) {
        ready = w.tick + 15
        idle++
      } else idle = 0
      since = w.tick
    }
    if (route.length && w.tick % 3 === 0) {
      command = steer(w, route)
      if (command === w.want && w.moving) command = null
    }
    // Un giro che non finisce mai (un punto fuori dalla pista) si lascia perdere.
    if (w.tick - since > LONGEST_TRIP) {
      route = []
      since = w.tick
    }
    // Finito il giro senza essere tornati a casa: ci si va dritti.
    if (!w.home && !route.length && !w.pause) route = [[...w.exit]]
    if (w.home && w.moving && !w.pause && (!route.length || w.news.some((n) => n.what === 'presa'))) {
      command = REST
      route = []
      ready = w.tick + hand.think
    }
    if (command !== null) {
      turns = written(turns, w.tick - last, command)
      last = w.tick
    }
    step(data, w, command)
    if (w.news.some((n) => n.what === 'taglio' || n.what === 'arena')) {
      route = []
      ready = w.tick + hand.think + 20
    }
  }
  return { turns }
}

export const sampleConquestMoves = (data: ConquestData): ConquestMove[] => [
  ...[4_000, 1_500, 400].map((points) => playConquest(data, points)),
  { turns: '' },
]
