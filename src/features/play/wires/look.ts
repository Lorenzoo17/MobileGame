import type { Part } from '../../../../shared/wires.ts'

/** L'interno della macchina, dietro ai fili. */
export const SCREEN = '#241a5c'
export const INK = '#1d1445'
/** I colori dei fili. Uno sì e uno no hanno anche un tratteggio, per chi fa fatica con i colori. */
export const WIRES = [
  { color: '#ff5a52', dash: null },
  { color: '#ffd43b', dash: null },
  { color: '#4db5ff', dash: '#ffffff' },
  { color: '#57cc73', dash: '#1d1445' },
  { color: '#c79bff', dash: '#6a3fc0' },
  { color: '#ffffff', dash: null },
] as const
export const CONFETTI = ['#ffd43b', '#ff8270', '#74ccff', '#c6ee52', '#ffa6d5', '#ffffff']

/** «Spegni la ventola». */
export const PART_NAMES: Record<Part, string> = {
  lampadina: 'la lampadina',
  ventola: 'la ventola',
  campana: 'la campana',
  tromba: 'la tromba',
  stella: 'la stella',
  sveglia: 'la sveglia',
  radio: 'la radio',
  robot: 'il robot',
}
