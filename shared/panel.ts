import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * Il pannello dei premi: una griglia di figure e qualche combinazione da copiare. La prima figura si prende dalla prima
 * riga, la seconda dalla colonna di quella presa, la terza dalla riga, e così via; ogni casella si usa una volta sola. Un
 * premio si vince quando la sua combinazione compare, tutta di seguito, fra le figure prese: con le mosse contate bisogna
 * far servire la stessa figura a più premi. Se un livello finisce senza premi, o finisce il tempo, finisce la partita.
 */

export type Prize = { figures: number[]; coins: number }
export type PanelLevel = {
  size: number
  /** Le figure, riga per riga: numeri da 0 a KINDS − 1. */
  cells: number[]
  prizes: Prize[]
  moves: number
  /** Una strada che vince tutto: si fa vedere alla fine. */
  way: number[]
  limitMs: number
}
export type PanelData = { levels: PanelLevel[] }
/** Una casella toccata: dopo quanti ms dall'inizio della partita, e quale. ENOUGH = ci si accontenta e si va avanti. */
export type Step = [at: number, cell: number]
export type PanelMove = { steps: Step[] }

export const KINDS = 6
export const LEVELS = 40
export const ENOUGH = -1
export const START_MS = 900
export const NEXT_MS = 1_500
const VALUES = [100, 150, 200]

/** Quanto è difficile un livello: sale piano, un po' alla volta. */
export function planOf(n: number) {
  return {
    size: n < 5 ? 5 : 6,
    kinds: n < 3 ? 5 : KINDS,
    /** Quanto sono lunghe le combinazioni, e quante figure bastano per vincerle tutte. */
    lengths: n < 1 ? [2, 3] : n < 3 ? [2, 3, 3] : n < 7 ? [3, 3, 3] : n < 12 ? [3, 3, 4] : [3, 4, 4],
    way: n < 1 ? 4 : n < 3 ? 6 : n < 12 ? 7 : 8,
    moves: n < 1 ? 6 : 8,
    limitMs: Math.round(48_000 * 0.9 ** n),
  }
}

// ---------------------------------------------------------------- La partita

/** Dove si può prendere la prossima figura: la prima riga, poi la colonna dell'ultima presa, poi la sua riga, e così via. */
export function lineOf(size: number, path: number[]): number[] {
  const last = path.at(-1)
  const all = Array.from({ length: size }, (_, i) => i)
  if (last === undefined) return all
  const column = path.length % 2 === 1
  return all.map((i) => (column ? i * size + (last % size) : Math.floor(last / size) * size + i))
}
export const canTake = (size: number, path: number[], cell: number) => lineOf(size, path).includes(cell) && !path.includes(cell)

/** Quante figure di una combinazione sono già a posto: tutte, se è comparsa; se no, quelle con cui finiscono le prese. */
export function progressOf(figures: number[], taken: number[]) {
  const ends = (upTo: number, long: number) => figures.slice(0, long).every((one, i) => one === taken[upTo - long + i])
  for (let upTo = figures.length; upTo <= taken.length; upTo++) if (ends(upTo, figures.length)) return figures.length
  for (let long = Math.min(figures.length - 1, taken.length); long > 0; long--) if (ends(taken.length, long)) return long
  return 0
}
const takenOf = (level: PanelLevel, path: number[]) => path.map((cell) => level.cells[cell]!)
/** Come stanno i premi con queste caselle prese. */
export const standing = (level: PanelLevel, path: number[]) =>
  level.prizes.map(({ figures }) => {
    const done = progressOf(figures, takenOf(level, path))
    const won = done === figures.length
    return { done, won, lost: !won && figures.length - done > level.moves - path.length }
  })

export type Closed = { level: number; path: number[]; won: number; ms: number; coins: number }
export type Play = {
  level: number
  /** Da quando corre il tempo di questo livello, e quando finisce. */
  start: number
  end: number
  /** Da quando si può toccare la prossima casella. */
  free: number
  path: number[]
  closed: Closed[]
  /** I gettoni dei livelli chiusi e dei premi già vinti in questo. */
  coins: number
  over: { why: 'premi' | 'tempo' | 'finito'; at: number } | null
}

export const opening = (data: PanelData): Play => ({
  level: 0,
  start: START_MS,
  end: START_MS + data.levels[0]!.limitMs,
  free: START_MS,
  path: [],
  closed: [],
  coins: 0,
  over: null,
})

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0)
const valueOf = (level: PanelLevel, path: number[]) => sum(standing(level, path).map(({ won }, i) => (won ? level.prizes[i]!.coins : 0)))
/** Oltre ai premi: fino a 60 gettoni per il tempo rimasto, e 10 per ogni mossa risparmiata se si è vinto tutto. */
export function bonusOf(level: PanelLevel, path: number[], ms: number) {
  const won = standing(level, path).filter((one) => one.won).length
  const time = Math.round((60 * Math.max(0, 1 - ms / level.limitMs) * won) / level.prizes.length)
  return time + (won === level.prizes.length ? 10 * (level.moves - path.length) : 0)
}

/** Porta la partita fino all'istante t: conta solo se intanto il tempo è finito. */
export const advance = (play: Play, t: number): Play =>
  play.over || t < play.end ? play : { ...play, over: { why: 'tempo', at: play.end } }

/** Si tocca una casella, o ci si accontenta; null = non si può. */
export function step(data: PanelData, play: Play, [at, cell]: Step): Play | null {
  const level = data.levels[play.level]
  if (!level || play.over || at < play.free || at >= play.end) return null
  if (cell !== ENOUGH && !canTake(level.size, play.path, cell)) return null
  const path = cell === ENOUGH ? play.path : [...play.path, cell]
  const now = standing(level, path)
  const won = now.filter((one) => one.won).length
  if (cell === ENOUGH && !won) return null
  const coins = play.coins + valueOf(level, path) - valueOf(level, play.path)
  // Si va avanti quando non c'è più niente da vincere: tutto preso, mosse finite, o nessuna casella libera.
  const stuck = now.every((one) => one.won || one.lost) || lineOf(level.size, path).every((one) => path.includes(one))
  if (cell !== ENOUGH && !stuck) return { ...play, path, coins, free: at + 1 }
  if (!won) return { ...play, path, over: { why: 'premi', at } }
  const ms = at - play.start
  const bonus = bonusOf(level, path, ms)
  const closed = [...play.closed, { level: play.level, path, won, ms, coins: valueOf(level, path) + bonus }]
  const done = { ...play, path, closed, coins: coins + bonus }
  const next = data.levels[play.level + 1]
  if (!next) return { ...done, over: { why: 'finito', at } }
  const start = at + NEXT_MS
  return { ...done, level: play.level + 1, start, free: start, end: start + next.limitMs, path: [] }
}

/** Rifà tutta la partita; se si ferma prima, è finito il tempo. null = mosse che non tornano. */
export function replay(data: PanelData, { steps }: PanelMove): Play | null {
  let play: Play | null = opening(data)
  for (const one of steps) {
    play = step(data, play, one)
    if (!play) return null
  }
  return advance(play, Infinity)
}

/** Più di così una partita non può durare: con un po' di margine. */
export const PANEL_LIMIT_MS = 17 * 60_000

export function countPrizes(data: PanelData, move: PanelMove) {
  const end = replay(data, move)
  // A parità di gettoni vince chi ha chiuso i livelli in meno tempo.
  return end && { score: end.coins, tiebreak: end.closed.length ? Math.max(0, PANEL_LIMIT_MS - sum(end.closed.map((one) => one.ms))) : 0 }
}
/** Le mosse tornano e non sono più veloci dell'orologio (con un po' di margine per la rete). */
export const acceptablePanel = (data: PanelData, move: PanelMove, elapsedMs: number) =>
  !!replay(data, move) && (move.steps.at(-1)?.[0] ?? 0) <= elapsedMs + 1_500

export const panelMoveSchema = z.strictObject({
  steps: z.array(z.tuple([z.number().int().min(0).max(PANEL_LIMIT_MS), z.number().int().min(ENOUGH).max(35)])).max(LEVELS * 9),
})

export const PANEL_ACCURACY: AccuracyCurve = [
  [0, 0],
  [500, 25],
  [1_500, 52],
  [3_000, 80],
  [5_000, 100],
]
export const panelAccuracy = (coins: number) => curveAccuracy(PANEL_ACCURACY, coins)

// ---------------------------------------------------------------- Come nasce un livello

type Random = () => number
const pickOne = <T>(list: T[], random: Random) => list[Math.floor(random() * list.length)]!

/** Una strada a caso, lunga così, che rispetta le regole. */
function wander(size: number, length: number, random: Random) {
  let path: number[] = []
  while (path.length < length) {
    const free = lineOf(size, path).filter((cell) => !path.includes(cell))
    // Se si resta chiusi si ricomincia.
    path = free.length ? [...path, pickOne(free, random)] : []
  }
  return path
}
const within = (small: number[], big: number[]) => big.some((_, i) => small.every((one, k) => one === big[i + k]))

/**
 * Prima si traccia la strada vincente, poi le combinazioni si ritagliano lungo la strada, a cavallo l'una dell'altra: così
 * si possono sempre vincere tutte, ma solo facendo servire la stessa figura a più premi.
 */
export function generateLevel(n: number, random: Random = Math.random): PanelLevel {
  const { size, kinds, lengths, way: long, moves, limitMs } = planOf(n)
  let level: PanelLevel | null = null
  for (let look = 0; look < 400 && !level; look++) {
    const cells = Array.from({ length: size * size }, () => Math.floor(random() * kinds))
    const way = wander(size, long, random)
    const taken = way.map((cell) => cells[cell]!)
    const order = [...lengths].sort(() => random() - 0.5)
    // La prima combinazione comincia all'inizio della strada, l'ultima finisce alla fine, l'altra sta in mezzo.
    const starts = order.map((length, i) => {
      if (i === 0) return 0
      if (i === order.length - 1) return long - length
      const [from, to] = [1, long - length - 1]
      return from + Math.floor(random() * (to - from + 1))
    })
    const cuts = order.map((length, i) => taken.slice(starts[i], starts[i]! + length))
    const covered = way.every((_, at) => order.some((length, i) => at >= starts[i]! && at < starts[i]! + length))
    const clear = cuts.every((a, i) => a.every((one, k) => one !== a[k + 1]) && cuts.every((b, j) => i === j || !within(a, b)))
    if (!covered || !clear) continue
    // Le più lunghe valgono di più.
    const prizes = cuts.sort((a, b) => a.length - b.length).map((figures, i) => ({ figures, coins: VALUES[i]! }))
    level = { size, cells, prizes, moves, way, limitMs }
  }
  return level ?? plainLevel(n)
}
/** Se il caso non aiuta: ogni riga è spostata di uno rispetto a quella sopra, e la strada scende a scalini. */
function plainLevel(n: number): PanelLevel {
  const { size, kinds, lengths, way: long, moves, limitMs } = planOf(n)
  const cells = Array.from({ length: size * size }, (_, i) => ((i % size) + 2 * Math.floor(i / size)) % kinds)
  const way = Array.from({ length: long }, (_, i) => (Math.ceil(i / 2) % size) * size + (Math.floor(i / 2) % size))
  const taken = way.map((cell) => cells[cell]!)
  const starts = lengths.map((length, i) => Math.round((i * (long - length)) / (lengths.length - 1)))
  const prizes = lengths.map((length, i) => ({ figures: taken.slice(starts[i], starts[i]! + length), coins: VALUES[i]! }))
  return { size, cells, prizes, moves, way, limitMs }
}
export const generatePanelData = (random: Random = Math.random): PanelData => ({
  levels: Array.from({ length: LEVELS }, (_, n) => generateLevel(n, random)),
})

// ---------------------------------------------------------------- Chi gioca per finta, per le prove

/** La strada più corta che vince almeno questi premi (gli indici); null = non trovata guardando solo le caselle utili. */
export function findWay(level: PanelLevel, want: number[], random: Random = Math.random): number[] | null {
  let best: number[] | null = null
  const walk = (path: number[], idle: number) => {
    if (best && path.length >= best.length) return
    const now = standing(level, path)
    if (want.every((i) => now[i]!.won)) {
      best = path
      return
    }
    if (path.length >= level.moves || want.some((i) => now[i]!.lost)) return
    for (const cell of lineOf(level.size, path).sort(() => random() - 0.5)) {
      if (path.includes(cell)) continue
      const next = standing(level, [...path, cell])
      const useful = want.some((i) => next[i]!.done > 0 && !now[i]!.won)
      if (useful || idle > 0) walk([...path, cell], useful ? idle : idle - 1)
    }
  }
  walk([], 2)
  return best
}

type Skill = {
  /** Quanto ci mette a trovare la strada per un premio; per più premi insieme ci vuole di più. */
  look?: number
  /** Quanto spesso riesce a vedere come mettere insieme un premio in più. */
  sight?: number
  random?: Random
}
/** Cerca quanti più premi riesce a vedere, poi tocca le caselle una dopo l'altra. */
export function playPanel(data: PanelData, { look = 4_500, sight = 0.6, random = Math.random }: Skill = {}): PanelMove {
  const steps: Step[] = []
  let play = opening(data)
  while (!play.over) {
    const level = data.levels[play.level]!
    const order = level.prizes.map((_, i) => i).sort(() => random() - 0.5)
    let count = 1
    while (count < order.length && random() < sight) count++
    let way: number[] | null = null
    for (; count > 0 && !way; count--) way = findWay(level, order.slice(0, count), random)
    const found = count + 1
    const figures = sum(level.prizes.map((one) => one.figures.length)) / level.prizes.length
    const think = look * found ** 1.3 * (figures / 3) * (level.size / 5) * (0.6 + 0.8 * random())
    let at = play.start + Math.round(think)
    const before = play
    for (const cell of [...(way ?? level.way), ENOUGH]) {
      const next = step(data, play, [at, cell])
      if (!next) break
      steps.push([at, cell])
      play = next
      if (play.over || play.level !== before.level) break
      at += 350 + Math.round(300 * random())
    }
    if (play.level === before.level) break
  }
  return { steps }
}

/** Alcune partite valide, dalla più lunga alla vuota: per i dati di prova e i test. */
export const samplePanelMoves = (data: PanelData): PanelMove[] => [
  playPanel(data, { look: 2_500, sight: 0.9 }),
  playPanel(data),
  playPanel(data, { look: 8_000, sight: 0.3 }),
  { steps: [[START_MS + 1_000, 0]] },
  { steps: [] },
]
