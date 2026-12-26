/** I paesaggi: uno ogni LOOK_LONG metri, a giro. */
export type LookName = 'mare' | 'campagna' | 'fiera'
type Look = { name: LookName; ground: string; band: string; kinds: [left: string[], right: string[]] }
export const LOOKS: Look[] = [
  {
    name: 'mare',
    ground: '#8fd694',
    band: '#9ee0a2',
    kinds: [
      ['ombrellone', 'palma'],
      ['palma', 'albero', 'palma'],
    ],
  },
  {
    name: 'campagna',
    ground: '#d3c15f',
    band: '#dfcd70',
    kinds: [
      ['girasole', 'albero', 'girasole'],
      ['fieno', 'albero', 'girasole'],
    ],
  },
  {
    name: 'fiera',
    ground: '#3f7f86',
    band: '#498d92',
    kinds: [
      ['tendone', 'lampione'],
      ['lampione', 'tendone'],
    ],
  },
]
/** Ogni quanti metri cambia il paesaggio, e in quanti il cielo sfuma nel prossimo. */
export const LOOK_LONG = 500
const FADE = 45
export const lookAt = (y: number) => LOOKS[Math.floor(Math.max(0, y) / LOOK_LONG) % LOOKS.length]!
/** I paesaggi che si vedono, dal più vecchio: quello di adesso, e sopra quello che arriva, che sfuma. */
export function sightsAt(y: number) {
  const n = Math.floor(y / LOOK_LONG)
  const fading = Math.max(0, (y - (n + 1) * LOOK_LONG + FADE) / FADE)
  const now = { look: LOOKS[n % LOOKS.length]!, sight: 1 }
  return fading > 0 ? [now, { look: LOOKS[(n + 1) % LOOKS.length]!, sight: fading }] : [now]
}

export const ROAD = { asphalt: '#5b4f95', band: '#625699', line: '#ffffff', kerb: '#fff4e0', kerbRed: '#ff5a4e' }
export const SEA = { sand: '#ffe3a8', foam: '#ffffff', water: '#3fb4e6' }

/** Un numero fra 0 e 1 sempre uguale per lo stesso posto. */
export const chance = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}
