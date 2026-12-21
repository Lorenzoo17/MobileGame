import type { Drum, Instrument } from './songs.ts'

/*
 * I mattoni del suono: una nota con la sua forma, un soffio di rumore, e gli strumenti fatti con questi due.
 * Non ci sono file audio: tutto si calcola qui, quindi non c'è niente da scaricare e funziona anche senza rete.
 */

/** Dove si suona: il motore vero, o uno finto che registra (per le prove). */
export type Out = { ctx: BaseAudioContext; to: AudioNode }

const SILENCE = 0.0001

type Shape = {
  at: number
  level: number
  attack?: number
  /** Quanto resta pieno prima di spegnersi. */
  hold?: number
  decay: number
  /** Da -1 (sinistra) a 1 (destra). */
  pan?: number
}

function envelope({ ctx, to }: Out, { at, level, attack = 0.004, hold = 0, decay, pan = 0 }: Shape) {
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(SILENCE, at)
  gain.gain.linearRampToValueAtTime(level, at + attack)
  gain.gain.setValueAtTime(level, at + attack + hold)
  gain.gain.exponentialRampToValueAtTime(SILENCE, at + attack + hold + decay)
  if (pan) {
    const side = ctx.createStereoPanner()
    side.pan.value = pan
    gain.connect(side).connect(to)
  } else gain.connect(to)
  return { gain, end: at + attack + hold + decay + 0.02 }
}

export type Tone = Shape & {
  wave?: OscillatorType
  freq: number
  /** La nota scivola fin qui, in `glide` secondi (o per tutta la durata). */
  slide?: number
  glide?: number
  detune?: number
  /** Taglia gli acuti sopra questa frequenza: più dolce. */
  soft?: number
  /** Il tremolio della voce: quante volte al secondo e di quanto (in centesimi di semitono). */
  vibrato?: readonly [rate: number, cents: number]
}

export function tone(out: Out, t: Tone) {
  const { ctx } = out
  const { gain, end } = envelope(out, t)
  const osc = ctx.createOscillator()
  osc.type = t.wave ?? 'sine'
  osc.frequency.setValueAtTime(t.freq, t.at)
  if (t.slide) osc.frequency.exponentialRampToValueAtTime(t.slide, t.at + (t.glide ?? end - t.at))
  if (t.detune) osc.detune.value = t.detune
  if (t.vibrato) {
    const wobble = ctx.createOscillator()
    const depth = ctx.createGain()
    wobble.frequency.value = t.vibrato[0]
    // Il vibrato entra piano, come chi fischia davvero.
    depth.gain.setValueAtTime(0, t.at)
    depth.gain.linearRampToValueAtTime(t.vibrato[1], t.at + 0.25)
    wobble.connect(depth).connect(osc.detune)
    wobble.start(t.at)
    wobble.stop(end)
  }
  if (t.soft) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = t.soft
    osc.connect(filter).connect(gain)
  } else osc.connect(gain)
  osc.start(t.at)
  osc.stop(end)
}

const hiss = new WeakMap<BaseAudioContext, AudioBuffer>()
/** Un secondo e mezzo di rumore bianco, fatto una volta sola. */
function hissOf(ctx: BaseAudioContext) {
  let buffer = hiss.get(ctx)
  if (!buffer) {
    buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.5), ctx.sampleRate)
    const data = buffer.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
    hiss.set(ctx, buffer)
  }
  return buffer
}

const NARROW = 2.4

export type Breath = Shape & {
  filter: BiquadFilterType
  freq: number
  slide?: number
  q?: number
}

/** Un soffio: acqua, vento, spazzole, colpi secchi, secondo il filtro. */
export function breath(out: Out, b: Breath) {
  const { ctx } = out
  // Un filtro stretto lascia passare poco: si alza, così un livello vale lo stesso per tutti i soffi.
  const { gain, end } = envelope(out, b.filter === 'bandpass' ? { ...b, level: b.level * NARROW } : b)
  const source = ctx.createBufferSource()
  source.buffer = hissOf(ctx)
  source.loop = true
  const filter = ctx.createBiquadFilter()
  filter.type = b.filter
  filter.Q.value = b.q ?? 1
  filter.frequency.setValueAtTime(b.freq, b.at)
  if (b.slide) filter.frequency.exponentialRampToValueAtTime(b.slide, end)
  source.connect(filter).connect(gain)
  // Ogni soffio comincia da un punto diverso: così due di fila non sono identici.
  source.start(b.at, Math.random())
  source.stop(end)
}

export const hertz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)

// ---------------------------------------------------------------- Gli strumenti

type Play = (out: Out, note: { midi: number; at: number; seconds: number; level: number }) => void

export const INSTRUMENTS: Record<Instrument, Play> = {
  /** Il carillon. */
  carillon: (out, { midi, at, level }) => {
    const freq = hertz(midi)
    tone(out, { freq, at, level, attack: 0.002, decay: 1.1 })
    tone(out, { freq: freq * 3, at, level: level * 0.22, attack: 0.001, decay: 0.35 })
    tone(out, { freq: freq * 6.2, at, level: level * 0.08, attack: 0.001, decay: 0.12 })
  },
  /** Una corda pizzicata: ukulele, mandolino. */
  corda: (out, { midi, at, level }) => {
    const freq = hertz(midi)
    tone(out, { wave: 'triangle', freq, at, level, attack: 0.002, decay: 0.55, soft: 3200 })
    tone(out, { wave: 'sawtooth', freq, at, level: level * 0.22, attack: 0.001, decay: 0.12, soft: 4200 })
  },
  /** Le barre di legno. */
  marimba: (out, { midi, at, level }) => {
    const freq = hertz(midi)
    tone(out, { freq, at, level, attack: 0.002, decay: 0.42 })
    tone(out, { freq: freq * 4, at, level: level * 0.24, attack: 0.001, decay: 0.09 })
  },
  /** Chi fischietta. */
  fischio: (out, { midi, at, seconds, level }) => {
    const freq = hertz(midi)
    const hold = Math.max(0.03, seconds - 0.12)
    tone(out, { freq: freq * 0.97, slide: freq, glide: 0.05, at, level, attack: 0.04, hold, decay: 0.12, vibrato: [5.5, 14] })
    breath(out, { filter: 'bandpass', freq, q: 9, at, level: level * 0.06, attack: 0.03, hold, decay: 0.08 })
  },
  /** L'organetto della fiera. */
  organetto: (out, { midi, at, seconds, level }) => {
    const freq = hertz(midi)
    const hold = Math.max(0.02, seconds - 0.1)
    tone(out, { freq, at, level: level * 0.8, attack: 0.012, hold, decay: 0.08 })
    tone(out, { freq: freq * 2, at, level: level * 0.34, attack: 0.01, hold, decay: 0.07 })
    tone(out, { wave: 'triangle', freq: freq * 3, at, level: level * 0.1, attack: 0.008, hold, decay: 0.05 })
  },
  fisarmonica: (out, { midi, at, seconds, level }) => {
    const freq = hertz(midi)
    const hold = Math.max(0.03, seconds - 0.1)
    for (const detune of [-7, 7]) {
      tone(out, { wave: 'sawtooth', freq, detune, at, level: level * 0.42, attack: 0.03, hold, decay: 0.1, soft: 2100 })
    }
  },
  /** Un clarinetto un po' giocattolo. */
  clarinetto: (out, { midi, at, seconds, level }) => {
    const freq = hertz(midi)
    const hold = Math.max(0.03, seconds - 0.1)
    tone(out, { wave: 'square', freq, at, level: level * 0.5, attack: 0.018, hold, decay: 0.08, soft: 1500, vibrato: [5, 9] })
  },
  trombetta: (out, { midi, at, seconds, level }) => {
    const freq = hertz(midi)
    const hold = Math.max(0.02, seconds - 0.12)
    tone(out, { wave: 'sawtooth', freq, at, level: level * 0.5, attack: 0.02, hold, decay: 0.1, soft: 2300 })
    tone(out, { wave: 'triangle', freq, at, level: level * 0.4, attack: 0.015, hold, decay: 0.1 })
  },
  /** Il suono dei videogiochi di una volta, ma morbido. */
  gettone: (out, { midi, at, seconds, level }) => {
    const freq = hertz(midi)
    tone(out, { wave: 'square', freq, at, level: level * 0.4, attack: 0.004, hold: Math.min(0.12, seconds * 0.5), decay: 0.16, soft: 2600 })
  },
  basso: (out, { midi, at, seconds, level }) => {
    const freq = hertz(midi)
    tone(out, {
      wave: 'triangle',
      freq,
      at,
      level,
      attack: 0.006,
      hold: Math.min(0.1, seconds * 0.3),
      decay: Math.max(0.16, seconds * 0.7),
      soft: 700,
    })
    // Un filo d'ottava sopra: sugli altoparlanti dei telefoni i bassi veri non si sentono.
    tone(out, { freq: freq * 2, at, level: level * 0.3, attack: 0.005, decay: 0.2 })
  },
  /** Un tappeto dolce, sotto tutto. */
  velo: (out, { midi, at, seconds, level }) => {
    const freq = hertz(midi)
    for (const detune of [-5, 5]) {
      tone(out, {
        wave: 'triangle',
        freq,
        detune,
        at,
        level: level * 0.5,
        attack: 0.5,
        hold: Math.max(0.1, seconds - 0.7),
        decay: 0.7,
        soft: 1100,
      })
    }
  },
}

export const DRUMS: Record<Drum, (out: Out, at: number, level: number) => void> = {
  cassa: (out, at, level) => tone(out, { freq: 130, slide: 48, glide: 0.09, at, level: level * 1.1, attack: 0.002, decay: 0.16 }),
  rullante: (out, at, level) => {
    breath(out, { filter: 'bandpass', freq: 1900, q: 0.7, at, level: level * 0.25, attack: 0.001, decay: 0.11 })
    tone(out, { wave: 'triangle', freq: 190, slide: 140, at, level: level * 0.3, attack: 0.001, decay: 0.08 })
  },
  spazzola: (out, at, level) => breath(out, { filter: 'highpass', freq: 3800, at, level: level * 0.24, attack: 0.012, decay: 0.09 }),
  piatto: (out, at, level) => breath(out, { filter: 'highpass', freq: 7600, at, level: level * 0.2, attack: 0.001, decay: 0.045 }),
  legnetto: (out, at, level) => tone(out, { freq: 1050, slide: 880, at, level: level * 0.42, attack: 0.001, decay: 0.05 }),
  triangolo: (out, at, level) => tone(out, { freq: 4200, at, level: level * 0.12, attack: 0.001, decay: 0.5 }),
}
