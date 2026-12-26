import { hookAt, type Flight, type SwingData } from '../../../../shared/swing.ts'

/** I colori del tendone: cambiano ogni LOOK_LONG metri. Due strisce, la pista, e i due colori dei festoni. */
export type Look = { wall: string; wall2: string; floor: string; floor2: string; drapes: [string, string] }
export const LOOKS: Look[] = [
  { wall: '#5a45bd', wall2: '#6a54cf', floor: '#e8b26f', floor2: '#dfa660', drapes: ['#ff8270', '#fff4e0'] },
  { wall: '#0f7f86', wall2: '#17949a', floor: '#e6c07f', floor2: '#dcb470', drapes: ['#ffc531', '#fff4e0'] },
  { wall: '#a83b78', wall2: '#bd4a8a', floor: '#e9ad7a', floor2: '#dfa06b', drapes: ['#74ccff', '#fff4e0'] },
  { wall: '#2b3f9e', wall2: '#364db4', floor: '#dba86f', floor2: '#d09c62', drapes: ['#ffa6d5', '#fff4e0'] },
]
export const LOOK_LONG = 150
export const lookAt = (x: number) => LOOKS[Math.floor(Math.max(0, x) / LOOK_LONG) % LOOKS.length]!

export const INK = '#1d1445'
export const ROPE = { fisso: '#fff4e0', mobile: '#fff4e0', breve: '#fff4e0', elastico: '#4be0b0' } as const

/** Di quanto è inclinato chi vola, in radianti: appeso segue la corda, in aria continua a girare in avanti. */
export function leanOf(data: SwingData, f: Flight, before: number, lean: number) {
  if (f.hook === null) return lean - Math.max(0, f.spin - before) * Math.PI * 2
  const [hx, hy] = hookAt(data.hooks[f.hook]!, f.tick)
  return -Math.atan2(hx - f.x, hy - f.y)
}

/** Un numero fra 0 e 1 sempre uguale per lo stesso posto. */
export const chance = (n: number) => {
  const v = Math.sin(n * 91.7 + 4.3) * 43758.5453
  return v - Math.floor(v)
}
