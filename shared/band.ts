import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * La banda stonata: un brano di circa un minuto, diverso ogni giorno, in quattro parti sempre più svelte.
 * Le note scendono su tre corsie, una per musicista; si tocca il musicista quando la nota arriva, e le note
 * lunghe si tengono premute. Contano la precisione di ogni nota, le note prese di fila (combo) e gli errori.
 *
 * Il telefono manda solo quando si è premuto e lasciato; il server rifà il concerto e conta i punti.
 * Tutti i tempi sono in millisecondi dall'inizio, interi.
 */

/** Tromba, fisarmonica, tamburo: da sinistra a destra. */
export const LANES = 3
export type Lane = 0 | 1 | 2
/** Una nota: quando arriva, per chi è, quanto va tenuta (0 = un tocco) e che cosa suona. */
export type Note = { at: number; lane: Lane; hold: number; midi: number[] }
/** Una battuta da quattro: quando comincia, quanto dura un battito, e il suo accordo ("" = si conta soltanto). */
export type Bar = { at: number; beat: number; chord: string }
export type BandData = { bars: Bar[]; notes: Note[]; end: number }

export type Press = [lane: number, down: number, up: number]
export type BandMove = { presses: Press[] }

/** Una nota si prende fino a questo prima o dopo. */
export const WINDOW = 150
/** Fino a qui è perfetta, fino a qui è buona; oltre è presto o tardi. */
export const PERFECT = 50
export const GOOD = 95
/** Sotto questo scarto non si toglie niente. */
const FLAWLESS = 20
/** Una nota lunga si può lasciare un po' prima della fine. */
export const RELEASE = 200
const NOTE_POINTS = 100
const HOLD_POINTS = 60
/** Un tocco a vuoto costa: a battere dappertutto non si guadagna niente. */
export const WASTE_POINTS = 30
/** Con quante note di fila i punti raddoppiano, e poi triplicano. */
export const COMBOS = [10, 30] as const
export const timesOf = (combo: number) => 1 + COMBOS.filter((n) => combo >= n).length

/** Dopo la fine del brano resta il tempo di mandare la partita. */
const SPARE_MS = 5_000
export const limitOf = (data: BandData) => data.end + SPARE_MS
/** Un brano non dura mai più di così. */
const MAX_MS = 100_000
export const MAX_PRESSES = 900

const time = z.number().int().min(0).max(MAX_MS)
export const bandMoveSchema = z.strictObject({
  presses: z
    .array(
      z.tuple([
        z
          .number()
          .int()
          .min(0)
          .max(LANES - 1),
        time,
        time,
      ]),
    )
    .max(MAX_PRESSES),
})

// ---------------------------------------------------------------- Il concerto

export type Mark = {
  /** Quando è successo. */
  time: number
  /** Una nota presa, una nota lunga tenuta fino a un certo punto, una nota saltata, un tocco a vuoto. */
  kind: 'presa' | 'tenuta' | 'saltata' | 'vuoto'
  lane: number
  /** Quale nota (per indice), e quale tocco. */
  note: number | null
  press: number | null
  /** Di quanto si è fuori tempo: meno di zero è presto. */
  off: number
  /** Per le note lunghe, quanta parte si è tenuta (da 0 a 1). */
  part: number
  points: number
}
export type Show = { marks: Mark[]; score: number; combo: number; longest: number; errors: number }

export type Grade = 'perfetta' | 'buona' | 'presto' | 'tardi'
export const gradeOf = (off: number): Grade =>
  Math.abs(off) <= PERFECT ? 'perfetta' : Math.abs(off) <= GOOD ? 'buona' : off < 0 ? 'presto' : 'tardi'

/** Da 100 a 40: ogni millisecondo fuori tempo toglie un po'. */
const timingPoints = (off: number) => {
  const late = Math.max(0, Math.abs(off) - FLAWLESS) / (WINDOW - FLAWLESS)
  return Math.round(NOTE_POINTS * (1 - 0.6 * late))
}

/** Tocchi in ordine, e su ogni corsia un dito alla volta. */
export function validPresses(presses: readonly Press[]) {
  const free = Array.from({ length: LANES }, () => -1)
  let last = 0
  for (const [lane, down, up] of presses) {
    if (down < last || up < down || down <= free[lane]!) return false
    last = down
    free[lane] = up
  }
  return true
}

/**
 * Il concerto fino al momento t, uguale sul telefono (mentre si suona) e sul server (alla fine).
 * Un dito ancora giù ha up = Infinity. I tocchi prima della prima nota e dopo l'ultima non contano: ci si scalda.
 */
export function perform(data: BandData, presses: readonly Press[], t = Infinity): Show {
  const { notes } = data
  const marks: Mark[] = []
  const first = (notes[0]?.at ?? 0) - WINDOW
  const last = Math.max(0, ...notes.map((n) => n.at + n.hold)) + WINDOW
  for (let lane = 0; lane < LANES; lane++) {
    const mine = notes.flatMap((note, i) => (note.lane === lane ? [{ note, i }] : []))
    let next = 0
    const skip = (until: number) => {
      while (next < mine.length && mine[next]!.note.at + WINDOW < until) {
        const { note, i } = mine[next++]!
        marks.push({ time: note.at + WINDOW, kind: 'saltata', lane, note: i, press: null, off: 0, part: 0, points: 0 })
      }
    }
    presses.forEach(([pressLane, down, up], press) => {
      if (pressLane !== lane || down > t) return
      skip(down)
      const found = mine[next]
      if (!found || down < found.note.at - WINDOW) {
        if (down >= first && down <= last) {
          marks.push({ time: down, kind: 'vuoto', lane, note: null, press, off: 0, part: 0, points: -WASTE_POINTS })
        }
        return
      }
      next++
      const { note, i } = found
      const off = down - note.at
      marks.push({ time: down, kind: 'presa', lane, note: i, press, off, part: 1, points: timingPoints(off) })
      if (!note.hold) return
      const end = note.at + note.hold
      const left = Math.min(up, end)
      if (left > t) return
      const part = Math.max(0, Math.min(1, (left - note.at) / (note.hold - RELEASE)))
      marks.push({ time: left, kind: 'tenuta', lane, note: i, press, off, part, points: Math.round(HOLD_POINTS * part) })
    })
    skip(t)
  }
  marks.sort((a, b) => a.time - b.time || a.lane - b.lane)

  const show: Show = { marks, score: 0, combo: 0, longest: 0, errors: 0 }
  for (const mark of marks) {
    if (mark.kind === 'saltata' || mark.kind === 'vuoto') {
      show.combo = 0
      show.errors++
      show.score = Math.max(0, show.score + mark.points)
      continue
    }
    if (mark.kind === 'presa') show.combo++
    show.longest = Math.max(show.longest, show.combo)
    mark.points *= timesOf(show.combo)
    show.score += mark.points
    // Lasciata troppo presto: non è un errore, ma la fila si interrompe.
    if (mark.part < 1) show.combo = 0
  }
  return show
}

const TIEBREAK_TOP = 10_000
/** I punti del concerto; a parità vince chi ha fatto meno errori. */
export function countBand(data: BandData, { presses }: BandMove) {
  if (!validPresses(presses)) return null
  const { score, errors } = perform(data, presses)
  return { score, tiebreak: TIEBREAK_TOP - errors }
}

/** Non si può aver suonato più avanti del tempo passato davvero (con un po' di margine per la rete). */
export const acceptableBand = ({ presses }: BandMove, elapsedMs: number) =>
  validPresses(presses) && presses.every(([, , up]) => up <= elapsedMs + 1_500)

/** Il concerto perfetto. */
export const perfectBand = (data: BandData): BandMove => ({
  presses: data.notes.map(({ at, lane, hold }): Press => [lane, at, at + (hold || 60)]),
})
export const bestBand = (data: BandData) => perform(data, perfectBand(data).presses).score

/** Millesimi del punteggio perfetto → precisione. Con le combo ogni errore pesa, quindi 100 arriva prima di 1000. */
export const BAND_ACCURACY: AccuracyCurve = [
  [0, 0],
  [100, 25],
  [300, 55],
  [550, 78],
  [750, 90],
  [950, 100],
]
export function bandAccuracy(data: BandData, score: number) {
  const best = bestBand(data)
  return best ? curveAccuracy(BAND_ACCURACY, (1000 * score) / best) : 0
}

// ---------------------------------------------------------------- Il ritmo

/** A che battito siamo: fra due note la distanza sullo schermo è quella del ritmo, e la velocità quella del brano. */
export function beatAt({ bars }: BandData, ms: number) {
  let i = bars.length - 1
  while (i > 0 && bars[i]!.at > ms) i--
  const bar = bars[i]!
  return i * 4 + (ms - bar.at) / bar.beat
}

// ---------------------------------------------------------------- Il brano del giorno

type Random = () => number
const int = (random: Random, max: number) => Math.min(max - 1, Math.floor(random() * max))

/** Le parti del brano. Le note al secondo salgono sempre dello stesso poco: circa 1,5 – 2,3 – 3 – 3,8. */
export type Part = {
  bars: number
  bpm: number
  /** Quante note per battuta. */
  notes: number
  /** Quanto spesso le note cadono in levare, fra un battito e l'altro. */
  offbeat: number
  /** Quante battute hanno una nota lunga, e quante altre note si suonano mentre la si tiene. */
  holds: number
  during: number
  /** Quante battute hanno due note insieme. */
  doubles: number
}
export const PARTS: readonly Part[] = [
  { bars: 4, bpm: 100, notes: 3.6, offbeat: 0, holds: 0, during: 0, doubles: 0 },
  { bars: 8, bpm: 112, notes: 5, offbeat: 0.35, holds: 0.5, during: 0, doubles: 0 },
  { bars: 8, bpm: 126, notes: 6, offbeat: 0.6, holds: 0.5, during: 1, doubles: 0 },
  { bars: 8, bpm: 140, notes: 6.7, offbeat: 0.9, holds: 0.4, during: 2, doubles: 0.5 },
]
/** Il tempo per guardare il palco prima che si cominci a contare. */
const LEAD_MS = 900
/** Una battuta ha otto passi: un battito sono due. */
const STEPS = 8
/** Fra due note dello stesso musicista ci sono almeno questi passi: un pollice ce la fa sempre. */
const REST = 2
const HOLD_STEPS = 3

type Slot = { step: number; lane: Lane; hold: number }

/** Chi suona più volentieri su questo passo: la tromba sul battito forte, il tamburo in risposta. */
const tasteOf = (lane: number, step: number) => ((lane === 0 && step % 4 === 0) || (lane === 2 && step % 4 === 2) ? 1.6 : 1)

function makeBar(part: Part, random: Random): Slot[] {
  const count = Math.max(3, Math.min(STEPS, Math.floor(part.notes + random())))
  const steps = Array.from({ length: STEPS }, (_, step) => ({
    step,
    wish: step === 0 ? 9 : (step % 2 ? part.offbeat : 1) + random(),
  }))
    .sort((a, b) => b.wish - a.wish)
    .slice(0, count)
    .map(({ step }) => step)
    .sort((a, b) => a - b)
  const free = [0, 0, 0]
  const slots = steps.map((step): Slot => {
    const lanes = ([0, 1, 2] as const).filter((l) => free[l]! <= step)
    const lane = lanes.map((l) => ({ l, wish: tasteOf(l, step) * (0.4 + random()) })).sort((a, b) => b.wish - a.wish)[0]!.l
    free[lane] = step + REST
    return { step, lane, hold: 0 }
  })
  if (random() < part.holds) {
    const long = slots.filter((s) => s.step === 0 || s.step === 4)[int(random, 2)] ?? slots[0]!
    long.hold = HOLD_STEPS
    // Mentre si tiene una nota se ne suonano poche altre, e solo degli altri musicisti.
    let kept = 0
    let last = long.step
    return slots.filter((s) => {
      if (s === long || s.step < long.step || s.step > long.step + HOLD_STEPS) return true
      if (s.lane === long.lane || kept >= part.during || s.step < last + REST) return false
      kept++
      last = s.step
      return true
    })
  }
  if (random() < part.doubles) {
    const lead = slots.find((s) => s.step === 4) ?? slots[0]!
    slots.push({ step: lead.step, lane: ((lead.lane + 1 + int(random, 2)) % LANES) as Lane, hold: 0 })
  }
  return slots
}

/** Toglie quello che due pollici non possono fare: note troppo vicine sulla stessa corsia, tre dita insieme. */
function tidy(slots: Slot[]): Slot[] {
  const free = [0, 0, 0]
  const out: Slot[] = []
  for (const slot of [...slots].sort((a, b) => a.step - b.step || b.hold - a.hold)) {
    const busy = out.filter((s) => s.step === slot.step || (s.step < slot.step && s.step + s.hold >= slot.step))
    if (busy.length >= 2) continue
    const lane = ([slot.lane, 0, 1, 2] as const).find((l) => free[l]! <= slot.step && !busy.some((s) => s.lane === l))
    if (lane === undefined) continue
    free[lane] = slot.step + Math.max(REST, slot.hold + 1)
    out.push({ ...slot, lane })
  }
  return out
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
const SCALE = [0, 2, 4, 5, 7, 9, 11]
type Chord = readonly [degree: number, minor?: 'm']
/** Giri di quattro accordi, allegri, e come si chiude quando ripartono. */
const TURNS: readonly (readonly Chord[])[] = [
  [[0], [7], [9, 'm'], [5]],
  [[0], [9, 'm'], [5], [7]],
  [[0], [5], [0], [7]],
  [[0], [4, 'm'], [5], [7]],
]
const CLOSE: readonly Chord[] = [[5], [7]]
const inKey = (key: number, midi: number) => SCALE.includes((((midi - key) % 12) + 12) % 12)

/** La tromba canta: sul battito una nota dell'accordo vicina a quella di prima, in levare un passo di scala. */
function sing(before: number, strong: boolean, tones: number[], key: number, random: Random) {
  const range = Array.from({ length: 15 }, (_, i) => 67 + i)
  const want = before + (random() < 0.5 ? -1 : 1) * (strong ? 1 + int(random, 5) : 2)
  const allowed = range.filter((m) => (strong ? tones.includes(m % 12) : inKey(key, m) && m !== before))
  return allowed.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a))
}
/** Due note dell'accordo per la fisarmonica, attorno al Do centrale. */
const pairOf = (tones: number[], up: boolean) => {
  const near = Array.from({ length: 14 }, (_, i) => 60 + i).filter((m) => tones.includes(m % 12))
  return up ? near.slice(1, 3) : near.slice(0, 2)
}

export function generateBandData(random: Random = Math.random): BandData {
  const home = [0, 2, 5, 7][int(random, 4)]!
  const turns = [TURNS[int(random, TURNS.length)]!, TURNS[int(random, TURNS.length)]!]
  const bars: Bar[] = [{ at: LEAD_MS, beat: Math.round(60_000 / PARTS[0]!.bpm), chord: '' }]
  const slots: Slot[] = []
  const chords: { tones: number[]; key: number }[] = [{ tones: [], key: home }]
  const addBar = (bpm: number, key: number, [degree, minor]: Chord) => {
    const before = bars.at(-1)!
    const root = (key + degree) % 12
    bars.push({ at: before.at + 4 * before.beat, beat: Math.round(60_000 / bpm), chord: NAMES[root]! + (minor ?? '') })
    chords.push({ key, tones: [0, minor ? 3 : 4, 7].map((n) => (root + n) % 12) })
    return (bars.length - 1) * STEPS
  }
  PARTS.forEach((part, p) => {
    // L'ultima parte sale di un tono: si sente che è il gran finale.
    const key = p === PARTS.length - 1 ? home + 2 : home
    // Ogni parte ha poche battute che tornano (a b a c a b a d): si imparano mentre si suona.
    const [a, b, c, d] = [0, 1, 2, 3].map(() => makeBar(part, random)) as [Slot[], Slot[], Slot[], Slot[]]
    const form = [a, b, a, c, a, b, a, d]
    for (let i = 0; i < part.bars; i++) {
      const turn = turns[p % 2]!
      const start = addBar(part.bpm, key, i >= part.bars - 2 ? CLOSE[i - part.bars + 2]! : turn[i % 4]!)
      slots.push(...form[i]!.map((s) => ({ ...s, step: start + s.step })))
    }
  })
  // L'accordo finale, da tenere con due dita.
  const last = addBar(PARTS.at(-1)!.bpm, home + 2, [0])
  slots.push({ step: last, lane: 0, hold: 5 }, { step: last, lane: 1, hold: 5 })

  let voice = 74
  const notes = tidy(slots).map(({ step, lane, hold }): Note => {
    const bar = Math.floor(step / STEPS)
    const { at, beat } = bars[bar]!
    const inBar = step % STEPS
    const { tones, key } = chords[bar]!
    let midi = [inBar % 4 ? 38 : 36]
    if (lane === 0) {
      voice = step === last ? pairOf([tones[0]!], false)[0]! + 12 : sing(voice, inBar % 2 === 0, tones, key, random)
      midi = [voice]
    } else if (lane === 1) midi = pairOf(tones, inBar >= 4)
    return { at: at + Math.round((inBar * beat) / 2), lane, hold: Math.round((hold * beat) / 2), midi }
  })
  const final = bars.at(-1)!
  return { bars, notes, end: final.at + 4 * final.beat }
}

/** Solo le prime due parti: per la prova libera, che non svela il resto. */
export function openingOf(data: BandData): BandData {
  const bars = data.bars.slice(0, 1 + PARTS[0]!.bars + PARTS[1]!.bars)
  const end = data.bars[bars.length]!.at
  return { bars, notes: data.notes.filter((n) => n.at < end), end: end + 800 }
}

// ---------------------------------------------------------------- Il musicista finto, per le prove

type Skill = {
  /** Di quanto va fuori tempo, al massimo, in ms, e quante volte su una salta la nota. */
  drift?: number
  skip?: number
  /** Dopo quanti ms smette. */
  stop?: number
  random?: Random
}
export function playBand(data: BandData, { drift = 0, skip = 0, stop = Infinity, random = Math.random }: Skill = {}): BandMove {
  const presses = data.notes
    .filter((n) => n.at < stop && !(skip && random() < skip))
    .map(({ at, lane, hold }): Press => {
      const down = at + Math.round((random() + random() - 1) * drift)
      return [lane, down, down + (hold || 60)]
    })
  // Un dito si alza sempre prima di toccare di nuovo.
  for (let lane = 0; lane < LANES; lane++) {
    const mine = presses.filter((p) => p[0] === lane).sort((a, b) => a[1] - b[1])
    mine.forEach((p, i) => (p[2] = Math.min(p[2], (mine[i + 1]?.[1] ?? Infinity) - 1)))
  }
  return { presses: presses.sort((a, b) => a[1] - b[1]) }
}

export const sampleBandMoves = (data: BandData): BandMove[] => [
  perfectBand(data),
  playBand(data, { drift: 70 }),
  playBand(data, { drift: 120, skip: 0.1, stop: 30_000 }),
  { presses: [[0, 4_000, 4_100]] },
  { presses: [] },
]
