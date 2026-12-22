import type { BandData, Note } from '../../shared/band.ts'
import type { Cue } from './engine.ts'
import { chordOf } from './songs.ts'
import { DRUMS, INSTRUMENTS, type Out } from './synth.ts'

/*
 * La musica della Banda stonata: l'accompagnamento del brano del giorno, che suona da solo a tempo con il gioco,
 * e le note dei tre musicisti, che si sentono soltanto se chi gioca li tocca.
 */

/** L'accompagnamento: chi conta all'inizio, il basso, gli accordi e le spazzole, sempre più pieno. */
export function backingOf({ bars }: BandData): Cue[] {
  const cues: Cue[] = []
  bars.forEach(({ at, beat, chord }, i) => {
    /** Il passo s della battuta (otto per battuta), in ms. */
    const when = (s: number) => at + (s * beat) / 2
    const seconds = beat / 1000
    const drum = (kind: keyof typeof DRUMS, s: number, level: number) =>
      cues.push({ at: when(s), play: (out, t) => DRUMS[kind](out, t, level) })
    if (!chord) {
      for (const s of [0, 2, 4, 6]) drum('legnetto', s, s ? 0.8 : 1)
      return
    }
    const { root, tones } = chordOf(chord)
    const low = 40 + ((root - 40 + 120) % 12)
    const high = tones.map((t) => 55 + ((root + t - 55 + 120) % 12)).sort((a, b) => a - b)
    const note = (kind: 'basso' | 'velo' | 'corda', s: number, midi: number, length: number, level: number) =>
      cues.push({ at: when(s), play: (out, t) => INSTRUMENTS[kind](out, { midi, at: t, seconds: length, level }) })
    for (const midi of high) note('velo', 0, midi, 4 * seconds, 0.06)
    if (i === bars.length - 1) {
      // L'accordo finale: un colpo solo, e poi si lascia suonare.
      note('basso', 0, low, 2 * seconds, 0.3)
      drum('triangolo', 0, 1)
      drum('piatto', 0, 1)
      return
    }
    const busy = beat < 500
    note('basso', 0, low, seconds, 0.26)
    note('basso', 4, low + 7, seconds, 0.26)
    if (busy) for (const s of [2, 6]) note('basso', s, low + 12, seconds, 0.2)
    for (const s of [2, 6]) for (const midi of high) note('corda', s, midi, 0.2, 0.07)
    if (busy) for (const s of [3, 7]) for (const midi of high) note('corda', s, midi, 0.2, 0.045)
    // Il battito si sente sempre: è quello che serve per andare a tempo.
    for (const s of [0, 2, 4, 6]) drum('piatto', s, s % 4 ? 0.6 : 0.9)
    if (beat < 550) for (const s of [1, 3, 5, 7]) drum('spazzola', s, 0.3)
  })
  return cues.sort((a, b) => a.at - b.at)
}

/** La nota di un musicista. fine: quanto è a tempo, da 0 a 1. */
export function playerNote({ lane, midi }: Pick<Note, 'lane' | 'midi'>, seconds: number, fine: number) {
  const level = 0.7 + 0.3 * fine
  return (out: Out, at: number) => {
    if (lane === 0) INSTRUMENTS.trombetta(out, { midi: midi[0]!, at, seconds, level: 0.3 * level })
    else if (lane === 1) for (const m of midi) INSTRUMENTS.fisarmonica(out, { midi: m + 12, at, seconds, level: 0.2 * level })
    else {
      DRUMS.cassa(out, at, 0.32 * level)
      DRUMS.rullante(out, at, (midi[0]! > 36 ? 0.9 : 0.55) * level)
      // Tenuto premuto, il tamburo rulla.
      for (let t = 0.08; t < seconds - 0.05; t += 0.065) DRUMS.rullante(out, at + t, 0.32)
    }
  }
}
