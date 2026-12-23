import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * Sciroppo nei tubi: la macchina delle granite. Lo sciroppo scende dal serbatoio in cima, passa da una casella all'altra
 * e deve arrivare al bicchiere in fondo. I tubi non si girano: si scambiano di posto due alla volta, dopo aver scoperto
 * le caselle coperte. Dove lo sciroppo è già passato non si tocca più niente. I peperoncini non si spostano: se lo
 * sciroppo ci arriva, o se esce da un tubo che non combacia, la partita finisce. Senza fine, un livello dopo l'altro.
 *
 * Non c'è niente di casuale dopo la partenza: con le stesse mosse, il telefono e il server vedono la stessa cosa.
 */

/** I lati di una casella: 0 sopra, 1 destra, 2 sotto, 3 sinistra. */
export type Side = 0 | 1 | 2 | 3
/** Ogni tubo unisce due lati. */
export const ENDS = {
  dritto: [0, 2],
  piano: [1, 3],
  suDestra: [0, 1],
  giuDestra: [1, 2],
  giuSinistra: [2, 3],
  suSinistra: [3, 0],
} as const satisfies Record<string, readonly [Side, Side]>
export type Tube = keyof typeof ENDS
export const TUBES = Object.keys(ENDS) as Tube[]

/** Gelato: lo sciroppo rallenta. Frizzante: corre. Fisso: avvitato, non si sposta. */
export type Trait = 'gelato' | 'frizzante' | 'fisso'
export type Tile = { kind: Tube | 'peperoncino'; trait?: Trait }

export type Level = {
  rows: number
  cols: number
  /** La colonna del serbatoio, sopra, e quella del bicchiere, sotto. */
  from: number
  to: number
  /** Le caselle riga per riga, e quali sono coperte all'inizio. */
  tiles: Tile[]
  covered: number[]
  /** Quanto si aspetta prima che lo sciroppo parta, e quanto ci mette a riempire un tubo. */
  leadMs: number
  tubeMs: number
}
export type PipesData = { levels: Level[] }
/**
 * Una mossa: dopo quanti ms dall'inizio del livello, e su quali caselle.
 * Due diverse: si scambiano. La stessa due volte: si scopre. `GUSH` due volte: si apre tutto il rubinetto.
 */
export type Step = [ms: number, a: number, b: number]
export type PipesMove = { levels: Step[][] }

export const GUSH = 36
export const LEVELS = 30
/** Prima del primo livello la saracinesca si alza. */
export const START_MS = 700
/** Dal bicchiere pieno al livello dopo. */
export const NEXT_MS = 1_300
/** Col rubinetto tutto aperto, quanto ci mette lo sciroppo a passare un tubo. */
export const GUSH_MS = 170
/** La partita più lunga possibile. */
export const PIPES_LIMIT_MS = 12 * 60_000
/** A parità di livelli vince chi ci ha messo meno: per ogni livello conta quanto manca a un minuto. */
const SLOWEST_MS = 60_000

/** Le novità arrivano una alla volta, e a ogni livello il tempo cala della stessa piccola parte: niente muri dove si fermano tutti. */
export function planOf(n: number) {
  return {
    size: n < 4 ? 4 : n < 9 ? 5 : 6,
    peppers: n < 1 ? 0 : Math.min(7, 1 + Math.floor(n / 3)),
    /** Quante caselle su cento sono coperte. */
    covered: Math.min(85, 20 + 5 * n),
    /** Quante volte la strada pensata fa un giro in più. */
    bends: Math.min(3, Math.floor(n / 5)),
    cold: n < 3 ? 0 : 2,
    fizzy: n < 6 ? 0 : Math.min(5, Math.floor(n / 3)),
    fixed: n < 9 ? 0 : Math.min(6, n - 7),
    leadMs: Math.max(1_500, Math.round(10_500 * 0.92 ** n)),
    tubeMs: Math.max(350, Math.round(3_900 * 0.89 ** n)),
  }
}

// ---------------------------------------------------------------- Lo sciroppo che scorre

const opposite = (side: Side) => ((side + 2) % 4) as Side
/** La casella accanto, da un lato; null = fuori dalla macchina. */
export function nextTo({ rows, cols }: Pick<Level, 'rows' | 'cols'>, cell: number, side: Side) {
  const [r, c] = [Math.floor(cell / cols), cell % cols]
  if (side === 0) return r > 0 ? cell - cols : null
  if (side === 1) return c < cols - 1 ? cell + 1 : null
  if (side === 2) return r < rows - 1 ? cell + cols : null
  return c > 0 ? cell - 1 : null
}
/** Da dove esce chi entra in un tubo da un lato; null = lì il tubo è chiuso. */
export function exitOf({ kind }: Tile, from: Side): Side | null {
  if (kind === 'peperoncino') return null
  const [a, b] = ENDS[kind]
  return from === a ? b : from === b ? a : null
}

export type Flow = { cell: number; from: Side; to: Side; start: number; end: number }
export type End = {
  /** Il bicchiere è pieno, lo sciroppo è uscito dove il tubo non combacia, o è arrivato su un peperoncino. */
  why: 'pieno' | 'perdita' | 'peperoncino'
  at: number
  /** Da quale casella e lato è uscito (null = direttamente dal serbatoio). */
  cell: number | null
  side: Side
}
export type Play = {
  /** Quale delle caselle di partenza sta adesso in ogni posto. */
  tiles: number[]
  covered: boolean[]
  /** I tubi già presi dallo sciroppo, in ordine: l'ultimo si sta riempiendo. */
  flow: Flow[]
  /** Da quando a quando dura il pezzo in corso: l'attesa nel serbatoio, poi un tubo dopo l'altro. */
  start: number
  end: number
  gushing: boolean
  over: End | null
}

export const opening = (level: Level): Play => ({
  tiles: level.tiles.map((_, i) => i),
  covered: level.tiles.map((_, i) => level.covered.includes(i)),
  flow: [],
  start: 0,
  end: level.leadMs,
  gushing: false,
  over: null,
})
export const tileAt = (level: Level, play: Play, cell: number) => level.tiles[play.tiles[cell]!]!

/** Lo sciroppo passa alla casella dopo. */
function pour(level: Level, play: Play): Play {
  const last = play.flow.at(-1)
  const at = play.end
  const side = last ? last.to : 2
  const cell = last ? nextTo(level, last.cell, last.to) : level.from
  const over = (why: End['why']): Play => ({ ...play, over: { why, at, cell: last?.cell ?? null, side } })
  if (last && last.to === 2 && last.cell === (level.rows - 1) * level.cols + level.to) return over('pieno')
  if (cell === null || play.flow.some((f) => f.cell === cell)) return over('perdita')
  const covered = play.covered[cell] ? play.covered.map((c, i) => c && i !== cell) : play.covered
  const tile = tileAt(level, play, cell)
  if (tile.kind === 'peperoncino') return { ...over('peperoncino'), covered }
  const from = opposite(side)
  const to = exitOf(tile, from)
  if (to === null) return { ...over('perdita'), covered }
  const pace = tile.trait === 'gelato' ? 1.8 : tile.trait === 'frizzante' ? 0.5 : 1
  const end = at + (play.gushing ? GUSH_MS : Math.round(level.tubeMs * pace))
  return { ...play, covered, flow: [...play.flow, { cell, from, to, start: at, end }], start: at, end }
}

/** Porta lo sciroppo fino all'istante t. */
export function advance(level: Level, play: Play, t: number) {
  while (!play.over && play.end <= t) play = pour(level, play)
  return play
}

/** Una casella che si può prendere: scoperta, non fissa, e senza sciroppo dentro. */
export function movable(level: Level, play: Play, cell: number) {
  const tile = level.tiles[play.tiles[cell] ?? -1]
  return !!tile && !play.covered[cell] && tile.kind !== 'peperoncino' && tile.trait !== 'fisso' && !play.flow.some((f) => f.cell === cell)
}

/** Fa una mossa; null = non si può. */
export function act(level: Level, before: Play, [t, a, b]: Step): Play | null {
  const play = advance(level, before, t)
  if (play.over) return null
  if (a === GUSH && b === GUSH) {
    if (play.gushing) return null
    // Il pezzo in corso continua da dov'è, solo più in fretta.
    const long = play.end - play.start
    const quick = Math.min(long, GUSH_MS)
    const end = t + Math.round(((play.end - t) * quick) / long)
    const start = end - quick
    const flow = play.flow.map((f, i) => (i === play.flow.length - 1 ? { ...f, start, end } : f))
    return { ...play, gushing: true, start, end, flow }
  }
  if (a === b) return play.covered[a] ? { ...play, covered: play.covered.map((c, i) => c && i !== a) } : null
  if (!movable(level, play, a) || !movable(level, play, b)) return null
  const tiles = [...play.tiles]
  ;[tiles[a], tiles[b]] = [tiles[b]!, tiles[a]!]
  return { ...play, tiles }
}

/** La strada è pronta: da dov'è lo sciroppo si arriva al bicchiere passando solo da caselle scoperte. */
export function ready(level: Level, play: Play) {
  let probe: Play = { ...play, gushing: true }
  while (!probe.over) {
    const next = pour(level, probe)
    if (next.covered !== probe.covered) return false
    probe = next
  }
  return probe.over.why === 'pieno'
}

// ---------------------------------------------------------------- La partita

/** Un livello con tutte le sue mosse, fino alla fine; null = mosse che non tornano. */
export function runLevel(level: Level, steps: Step[]): (Play & { over: End }) | null {
  let play = opening(level)
  let last = 0
  for (const step of steps) {
    if (step[0] < last) return null
    last = step[0]
    const next = act(level, play, step)
    if (!next) return null
    play = next
  }
  return advance(level, play, Infinity) as Play & { over: End }
}

/** Quanti bicchieri pieni e in quanto tempo, e com'è l'ultimo livello giocato; null = mosse che non tornano. */
export function replay({ levels }: PipesData, move: PipesMove) {
  let passed = 0
  let used = 0
  let last: { n: number; play: Play } | null = null
  for (const [n, steps] of move.levels.entries()) {
    const level = levels[n]
    // Dopo una perdita non si gioca più.
    if (!level || passed < n) return null
    const play = runLevel(level, steps)
    if (!play) return null
    last = { n, play }
    if (play.over.why !== 'pieno') continue
    passed++
    used += play.over.at
  }
  return { passed, used, last }
}

export function countPipes(data: PipesData, move: PipesMove) {
  const end = replay(data, move)
  return end && { score: end.passed, tiebreak: Math.max(0, end.passed * SLOWEST_MS - end.used) }
}

/** Le mosse tornano e non sono più veloci dell'orologio (con un po' di margine per la rete). */
export function acceptablePipes(data: PipesData, move: PipesMove, elapsedMs: number) {
  const end = replay(data, move)
  if (!end) return false
  const unfinished = end.passed < move.levels.length ? (move.levels.at(-1)!.at(-1)?.[0] ?? 0) : 0
  return START_MS + end.used + unfinished + Math.max(0, move.levels.length - 1) * NEXT_MS <= elapsedMs + 1_500
}

const cell = z.number().int().min(0).max(GUSH)
export const pipesMoveSchema = z.strictObject({
  levels: z.array(z.array(z.tuple([z.number().int().min(0).max(PIPES_LIMIT_MS), cell, cell])).max(300)).max(LEVELS),
})

export const PIPES_ACCURACY: AccuracyCurve = [
  [0, 0],
  [2, 25],
  [5, 52],
  [8, 74],
  [11, 90],
  [14, 100],
]
export const pipesAccuracy = (levels: number) => curveAccuracy(PIPES_ACCURACY, levels)

// ---------------------------------------------------------------- Come nasce un livello

type Random = () => number
const int = (random: Random, n: number) => Math.min(n - 1, Math.floor(random() * n))
function shuffled<T>(random: Random, items: readonly T[]) {
  const list = [...items]
  for (let i = list.length - 1; i > 0; i--) {
    const j = int(random, i + 1)
    ;[list[i], list[j]] = [list[j]!, list[i]!]
  }
  return list
}
/** Il tubo che unisce due lati. */
const tubeOf = (a: Side, b: Side) => TUBES.find((k) => ENDS[k].every((s) => s === a || s === b))!
/** I tubi che servono lungo una strada, dal serbatoio al bicchiere. */
const tubesAlong = (grid: Pick<Level, 'rows' | 'cols'>, path: number[]) => {
  const towards = (a: number, b: number) => ([0, 1, 2, 3] as const).find((side) => nextTo(grid, a, side) === b)!
  return path.map((here, i) => tubeOf(i ? towards(here, path[i - 1]!) : 0, i < path.length - 1 ? towards(here, path[i + 1]!) : 2))
}

export function generateLevel(n: number, random: Random = Math.random): Level {
  const plan = planOf(n)
  const { size } = plan
  const grid = { rows: size, cols: size }
  // Il serbatoio sta a sinistra e il bicchiere a destra: sotto resta il posto per il rubinetto.
  const half = Math.floor(size / 2)
  const from = int(random, half)
  const to = size - 1 - int(random, half)

  // Una strada di sicuro possibile: si scende, si attraversa una volta, si scende. Poi qualche giro in più.
  const turn = int(random, size)
  const path: number[] = []
  for (let r = 0; r <= turn; r++) path.push(r * size + from)
  for (let c = from + 1; c <= to; c++) path.push(turn * size + c)
  for (let r = turn + 1; r < size; r++) path.push(r * size + to)
  for (let k = 0; k < plan.bends; k++) {
    const spots = path.slice(1).flatMap((b, i) =>
      ([0, 1, 2, 3] as const).flatMap((side) => {
        const [x, y] = [nextTo(grid, path[i]!, side), nextTo(grid, b, side)]
        return x !== null && y !== null && !path.includes(x) && !path.includes(y) ? [{ i, x, y }] : []
      }),
    )
    if (!spots.length) break
    const { i, x, y } = spots[int(random, spots.length)]!
    path.splice(i + 1, 0, x, y)
  }

  const all = Array.from({ length: size * size }, (_, i) => i)
  const free = shuffled(
    random,
    all.filter((i) => !path.includes(i)),
  )
  const tiles: Tile[] = []
  for (const i of free.splice(0, plan.peppers)) tiles[i] = { kind: 'peperoncino' }
  const needed = tubesAlong(grid, path)
  // I tubi fissi: metà sulla strada (e lì sono già quelli giusti), metà altrove.
  const bolted = shuffled(random, path).slice(0, Math.floor(plan.fixed / 2))
  for (const i of bolted) tiles[i] = { kind: needed[path.indexOf(i)]!, trait: 'fisso' }
  const anyTube = () => TUBES[int(random, TUBES.length)]!
  for (const i of free.splice(0, Math.ceil(plan.fixed / 2))) tiles[i] = { kind: anyTube(), trait: 'fisso' }
  // Tutti gli altri si mescolano: ci sono quelli che servono, più qualcuno a caso.
  const loose = needed.filter((_, i) => !bolted.includes(path[i]!))
  const places = all.filter((i) => !tiles[i])
  while (loose.length < places.length) loose.push(anyTube())
  const bag: Tile[] = shuffled(random, loose).map((kind, i) =>
    i < plan.cold ? { kind, trait: 'gelato' } : i < plan.cold + plan.fizzy ? { kind, trait: 'frizzante' } : { kind },
  )
  shuffled(random, places).forEach((place, i) => (tiles[place] = bag[i]!))

  const covered = shuffled(
    random,
    all.filter((i) => i !== from),
  ).slice(0, Math.round((all.length * plan.covered) / 100))
  return { ...grid, from, to, tiles, covered: covered.sort((a, b) => a - b), leadMs: plan.leadMs, tubeMs: plan.tubeMs }
}

export const generatePipesData = (random: Random = Math.random): PipesData => ({
  levels: Array.from({ length: LEVELS }, (_, n) => generateLevel(n, random)),
})

// ---------------------------------------------------------------- Chi gioca per finta, per le prove

/** La strada più corta che si può fare con i tubi che ci sono; null = nessuna. */
export function solve(level: Level): number[] | null {
  const { rows, cols, from, to, tiles } = level
  const goal = (rows - 1) * cols + to
  const pool = new Map<string, number>()
  for (const { kind, trait } of tiles) if (trait !== 'fisso') pool.set(kind, (pool.get(kind) ?? 0) + 1)
  const path: number[] = []
  const walk = (here: number, enter: Side, left: number): boolean => {
    const far = rows - 1 - Math.floor(here / cols) + Math.abs(to - (here % cols))
    if (far > left || path.includes(here)) return false
    const tile = tiles[here]!
    if (tile.kind === 'peperoncino') return false
    path.push(here)
    for (const exit of [2, 1, 3, 0] as const) {
      if (exit === enter) continue
      const kind = tubeOf(enter, exit)
      const bolted = tile.trait === 'fisso'
      if (bolted ? tile.kind !== kind : !pool.get(kind)) continue
      const done = here === goal && exit === 2
      const next = nextTo(level, here, exit)
      if (!done && next === null) continue
      if (!bolted) pool.set(kind, pool.get(kind)! - 1)
      if (done || walk(next!, opposite(exit), left - 1)) return true
      if (!bolted) pool.set(kind, pool.get(kind)! + 1)
    }
    path.pop()
    return false
  }
  for (let left = rows - 1 + Math.abs(to - from); left < rows * cols; left++) if (walk(from, 0, left)) return path
  return null
}

type Skill = {
  /** Quanto è lento rispetto a chi gioca con calma. */
  pace?: number
  /** Quanto spesso si confonde e perde tempo, a ogni scambio. */
  slip?: number
  /** Apre il rubinetto quando la strada è pronta. */
  gush?: boolean
  random?: Random
}
/** Gioca un livello: scopre quello che gli serve, mette i tubi in fila dal serbatoio in giù, apre il rubinetto. */
export function playLevel(level: Level, { pace = 1, slip = 0, gush = true, random = Math.random }: Skill = {}): Step[] {
  const steps: Step[] = []
  let play = opening(level)
  let t = Math.round(1_100 * pace)
  const go = (ms: number, a: number, b: number) => {
    t += Math.round(ms * pace * (0.8 + 0.4 * random()))
    const next = act(level, play, [t, a, b])
    if (next) {
      play = next
      steps.push([t, a, b])
    }
    return !!next
  }
  const path = solve(level) ?? []
  const needed = tubesAlong(level, path)
  for (const [i, here] of path.entries()) {
    if (play.covered[here]) go(420, here, here)
    const want = needed[i]!
    if (tileAt(level, play, here).kind === want) continue
    const fits = play.tiles
      .map((_, at) => at)
      .filter((at) => tileAt(level, play, at).kind === want && tileAt(level, play, at).trait !== 'fisso')
      .filter((at) => !path.slice(0, i).includes(at) && needed[path.indexOf(at)] !== want)
    const open = fits.filter((at) => !play.covered[at])
    // Se non se ne vede uno, si scoprono altre caselle finché non salta fuori.
    if (!open.length) {
      for (const other of shuffled(
        random,
        level.covered.filter((at) => play.covered[at]),
      ).slice(0, 2))
        go(330, other, other)
      if (fits[0] !== undefined && play.covered[fits[0]]) go(330, fits[0], fits[0])
    }
    const source = open[0] ?? fits[0]
    if (source === undefined) return steps
    if (random() < slip) t += Math.round(2_200 * pace)
    go(1_050, here, source)
  }
  if (gush && ready(level, play)) go(450, GUSH, GUSH)
  return steps
}

export function playPipes(data: PipesData, skill: Skill = {}): PipesMove {
  const levels: Step[][] = []
  for (const level of data.levels) {
    const steps = playLevel(level, skill)
    levels.push(steps)
    if (runLevel(level, steps)?.over.why !== 'pieno') break
  }
  return { levels }
}

/** Alcune partite valide, dalla più lunga alla vuota: per i dati di prova e i test. */
export const samplePipesMoves = (data: PipesData): PipesMove[] => [
  playPipes(data, { pace: 0.8 }),
  playPipes(data, { slip: 0.1 }),
  playPipes(data, { pace: 1.4, slip: 0.2 }),
  { levels: [[]] },
  { levels: [] },
]
