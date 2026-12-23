import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * Lo scrigno dei premi: una serratura da aprire con una forcina. Si gira la forcina intorno alla serratura per cercare il
 * punto giusto, poi si tiene premuto: la serratura comincia a girare. Nel punto giusto fa tutto il giro e si apre; negli
 * altri a un certo punto si blocca, tanto più tardi quanto più si è vicini. Se si continua a tenere premuto quando è
 * bloccata, la forcina si consuma, e se si rompe la partita finisce. Ogni scrigno ha una forcina nuova. Senza fine.
 *
 * Gli angoli sono in decimi di grado: 0 è in alto, e crescono in senso orario. Solo conti semplici: con le stesse mosse,
 * il telefono e il server vedono la stessa cosa.
 */

export type Lock = {
  /** La forcina va da −span a span. */
  span: number
  /** I punti giusti, uno per mandata: dopo la prima, il punto cambia posto. */
  spots: number[]
  /** Un punto che inganna: lì la serratura gira parecchio, ma non si apre. */
  decoy: number | null
  /** Quanto ci si può allontanare dal punto giusto. */
  sweet: number
  /** Da che distanza la serratura comincia a girare un po'. */
  near: number
  /** Quanto dura un giro intero, e quanto resiste la forcina con la serratura bloccata. */
  turnMs: number
  toughMs: number
  /** Quanti segni delle prove già fatte restano sulla serratura. */
  marks: number
}
export type LockData = { locks: Lock[] }
/** Una volta che si tiene premuto: dopo quanti ms dall'inizio della partita, con che angolo, e per quanto. */
export type Push = [at: number, angle: number, held: number]
export type LockMove = { pushes: Push[] }

export const LEVELS = 60
export const START_MS = 900
/** Dallo scrigno aperto a quello dopo, e dalla prima mandata alla seconda. */
export const NEXT_MS = 1_150
export const STAGE_MS = 350
/** Lasciando, la serratura torna indietro in un attimo. */
export const BACK_MS = 140
export const LOCK_LIMIT_MS = 15 * 60_000

/** Le novità arrivano una alla volta, e il resto si stringe a ogni livello della stessa piccola parte. */
export function planOf(n: number) {
  return {
    span: Math.min(1_500, 900 + 50 * n),
    sweet: Math.max(14, Math.round(120 * 0.91 ** n)),
    near: Math.max(130, Math.round(700 * 0.945 ** n)),
    /** Quanto spesso ci sono due mandate, e quanto spesso un punto che inganna. */
    double: n < 3 ? 0 : 0.4,
    decoy: n < 6 ? 0 : 0.5,
    turnMs: Math.max(420, 640 - 12 * n),
    toughMs: Math.max(480, Math.round(1_900 * 0.955 ** n)),
    marks: n < 5 ? 9 : n < 10 ? 2 : 1,
  }
}

// ---------------------------------------------------------------- La serratura

/** Fuori dal punto giusto la serratura non arriva mai fino in fondo, e un pochino si muove sempre. */
const ALMOST = 0.92
const STUCK = 0.07
const TRICK = 0.72
/** Quanto gira la serratura con la forcina in quel punto: 1 = si apre. */
export function opennessAt({ spots, decoy, sweet, near }: Lock, stage: number, angle: number) {
  const far = Math.abs(angle - spots[stage]!)
  if (far <= sweet) return 1
  const slope = (distance: number) => Math.max(0, 1 - distance / near)
  return Math.max(STUCK, ALMOST * slope(far - sweet), decoy === null ? 0 : TRICK * slope(Math.abs(angle - decoy)))
}

export type Opened = { lock: number; ms: number; tries: number; coins: number }
export type Play = {
  lock: number
  /** Quale mandata si sta aprendo. */
  stage: number
  /** Quando è arrivato lo scrigno, e da quando si può premere. */
  start: number
  free: number
  /** Quanto è già consumata la forcina, in ms. */
  worn: number
  /** Le prove andate male su questo scrigno, dall'ultima mandata: dove, e quanto ha girato la serratura. */
  tries: { angle: number; turned: number }[]
  tried: number
  opened: Opened[]
  coins: number
  over: { why: 'rotta' | 'finito'; at: number; angle: number } | null
}

export const opening = (): Play => ({
  lock: 0,
  stage: 0,
  start: START_MS,
  free: START_MS,
  worn: 0,
  tries: [],
  tried: 0,
  opened: [],
  coins: 0,
  over: null,
})

/** Cosa succede tenendo premuto lì: quando si blocca (null = mai), e quando finisce da solo, aperto o rotto. */
export function pushAt({ locks }: LockData, play: Play, angle: number) {
  const lock = locks[play.lock]!
  const open = opennessAt(lock, play.stage, angle)
  if (open === 1) return { open, jam: null, end: lock.turnMs }
  const jam = Math.round(open * lock.turnMs)
  return { open, jam, end: jam + lock.toughMs - play.worn }
}

/** I gettoni di uno scrigno: 40 per averlo aperto, fino a 30 per la forcina ancora buona e fino a 30 per la velocità. */
export function coinsOf({ toughMs, spots }: Lock, worn: number, ms: number) {
  const slow = Math.max(0, ms - 1_500 * spots.length)
  return 40 + Math.round(30 * (1 - worn / toughMs)) + Math.round(30 * Math.max(0, 1 - slow / (9_000 * spots.length)))
}

/** Si tiene premuto e si lascia; null = in quel momento, o per tanto tempo, non si può. */
export function push(data: LockData, play: Play, [at, angle, held]: Push): Play | null {
  const lock = data.locks[play.lock]
  if (!lock || play.over || at < play.free || Math.abs(angle) > lock.span) return null
  const { open, jam, end } = pushAt(data, play, angle)
  if (held > end) return null
  const until = at + held
  if (jam !== null) {
    const worn = play.worn + Math.max(0, held - jam)
    const turned = Math.min(open, held / lock.turnMs)
    const tries = held >= jam ? [...play.tries, { angle, turned }] : play.tries
    const next = { ...play, worn, tries, tried: play.tried + 1, free: until + BACK_MS }
    return held === end ? { ...next, over: { why: 'rotta', at: until, angle } } : next
  }
  // Lasciata troppo presto, nel punto giusto: la serratura torna indietro e non si è consumato niente.
  if (held < end) return { ...play, tried: play.tried + 1, free: until + BACK_MS }
  if (play.stage + 1 < lock.spots.length) return { ...play, stage: play.stage + 1, tries: [], free: until + STAGE_MS }
  const ms = until - play.start
  const coins = coinsOf(lock, play.worn, ms)
  const opened = [...play.opened, { lock: play.lock, ms, tries: play.tried, coins }]
  const done = { ...play, opened, coins: play.coins + coins }
  if (play.lock + 1 >= data.locks.length) return { ...done, over: { why: 'finito', at: until, angle } }
  const start = until + NEXT_MS
  return { ...done, lock: play.lock + 1, stage: 0, start, free: start, worn: 0, tries: [], tried: 0 }
}

/** Rifà tutta la partita; null = mosse che non tornano. */
export function replay(data: LockData, { pushes }: LockMove): Play | null {
  let play: Play | null = opening()
  for (const one of pushes) {
    play = push(data, play, one)
    if (!play) return null
  }
  return play
}

/** Quando finisce l'ultima mossa. */
export const lastOf = ({ pushes }: LockMove) => {
  const last = pushes.at(-1)
  return last ? last[0] + last[2] : 0
}
export function countCoins(data: LockData, move: LockMove) {
  const end = replay(data, move)
  // A parità di gettoni vince chi ha aperto gli scrigni in meno tempo.
  return (
    end && { score: end.coins, tiebreak: end.opened.length ? Math.max(0, LOCK_LIMIT_MS - end.opened.reduce((sum, o) => sum + o.ms, 0)) : 0 }
  )
}
/** Le mosse tornano e non sono più veloci dell'orologio (con un po' di margine per la rete). */
export const acceptableLock = (data: LockData, move: LockMove, elapsedMs: number) =>
  !!replay(data, move) && lastOf(move) <= elapsedMs + 1_500

const ms = z.number().int().min(0).max(LOCK_LIMIT_MS)
export const lockMoveSchema = z.strictObject({
  pushes: z.array(z.tuple([ms, z.number().int().min(-1_500).max(1_500), ms])).max(3_000),
})

export const LOCK_ACCURACY: AccuracyCurve = [
  [0, 0],
  [160, 25],
  [420, 55],
  [750, 80],
  [1_250, 100],
]
export const lockAccuracy = (coins: number) => curveAccuracy(LOCK_ACCURACY, coins)

// ---------------------------------------------------------------- Come nasce una serratura

type Random = () => number
export function generateLock(n: number, random: Random = Math.random): Lock {
  const plan = planOf(n)
  const { span, sweet, near, turnMs, toughMs, marks } = plan
  const reach = span - sweet
  /** Un angolo a caso, abbastanza lontano da quelli già presi. */
  const away = (taken: number[], gap: number) => {
    let angle = 0
    for (let i = 0; i < 30; i++) {
      angle = Math.round((random() * 2 - 1) * reach)
      if (taken.every((other) => Math.abs(other - angle) >= gap)) return angle
    }
    // Se il caso non aiuta, si va dalla parte più libera.
    return taken[0]! > 0 ? -reach : reach
  }
  // La forcina comincia in alto: lì il punto non c'è mai.
  const spots = [away([0], sweet + 120)]
  if (random() < plan.double) spots.push(away([spots[0]!], 350))
  const decoy = spots.length === 1 && random() < plan.decoy ? away([spots[0]!], Math.min(900, near + 350)) : null
  return { span, spots, decoy, sweet, near, turnMs, toughMs, marks }
}
export const generateLockData = (random: Random = Math.random): LockData => ({
  locks: Array.from({ length: LEVELS }, (_, n) => generateLock(n, random)),
})

// ---------------------------------------------------------------- Chi gioca per finta, per le prove

type Skill = {
  /** In quanti ms si accorge che è bloccata e lascia. */
  react?: number
  /** Di quanti decimi di grado sbaglia a mettere la forcina e a ricordare dov'era. */
  shaky?: number
  /** Quanto sbaglia a leggere di quanto ha girato la serratura. */
  blur?: number
  random?: Random
}
/** Prova, guarda quanto gira, scarta i punti impossibili e riprova in mezzo a quelli rimasti. */
export function playLock(data: LockData, { react = 260, shaky = 18, blur = 0.05, random = Math.random }: Skill = {}): LockMove {
  const pushes: Push[] = []
  const wobble = () => random() + random() - 1
  let play = opening()
  let [seen, at] = [-1, 0]
  let options: { angle: number; doubt: number }[] = []
  while (!play.over) {
    const lock = data.locks[play.lock]!
    const id = play.lock * 2 + play.stage
    if (id !== seen) {
      seen = id
      options = []
      for (let a = -lock.span; a <= lock.span; a += 10) options.push({ angle: a, doubt: 0 })
      if (!play.stage) at = 0
    }
    const least = Math.min(...options.map((o) => o.doubt))
    const good = options.filter((o) => o.doubt <= least + 0.6)
    const aim = good[Math.floor(good.length * (0.2 + 0.6 * random()))]!.angle
    const angle = Math.round(Math.max(-lock.span, Math.min(lock.span, aim + shaky * 2 * wobble())))
    const start = play.free + Math.round(330 + Math.abs(angle - at) * 0.35 + 180 * random())
    const { open, jam, end } = pushAt(data, play, angle)
    const held = jam === null ? end : Math.min(end, jam + Math.max(60, Math.round(react * (1 + 0.5 * wobble()))))
    const next = push(data, play, [start, angle, held])
    if (!next) break
    pushes.push([start, angle, held])
    at = angle
    play = next
    if (jam === null) continue
    // Quanto è lontano ogni punto possibile da quello che si è visto.
    const read = open + blur * 2 * wobble()
    for (const o of options) {
      const far = Math.abs(o.angle - aim)
      const would = far <= lock.sweet ? 1.25 : Math.max(STUCK, ALMOST * Math.max(0, 1 - (far - lock.sweet) / lock.near))
      o.doubt += Math.min(4, Math.abs(would - read) / (blur + shaky / lock.near + 0.02))
    }
  }
  return { pushes }
}

/** Alcune partite valide, dalla più lunga alla vuota: per i dati di prova e i test. */
export const sampleLockMoves = (data: LockData): LockMove[] => [
  playLock(data, { react: 180, shaky: 10, blur: 0.03 }),
  playLock(data),
  playLock(data, { react: 340, shaky: 30, blur: 0.09 }),
  { pushes: [[START_MS + 400, 0, pushAt(data, opening(), 0).end]] },
  { pushes: [] },
]
