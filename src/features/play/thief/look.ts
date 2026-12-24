import { reach, ROWS, TURNS, type Pose, type ThiefLevel } from '../../../../shared/thief.ts'

/** Le tinte della fiera di notte. */
export const INK = '#1d1445'
export const NIGHT = '#4739af'
export const TILES = ['#6a5bd6', '#6051c8'] as const
export const HEDGE = '#2f8f6b'
export const TORCH = '#ffe03d'
export const ALERT = '#ff4b3a'
export const OPEN = '#5fe08a'

/** Le caramelle, dalla meno alla più preziosa. */
export const SWEETS: Record<number, { name: string; color: string }> = {
  10: { name: 'caramella', color: '#ff8270' },
  20: { name: 'lecca-lecca', color: '#74ccff' },
  30: { name: 'ciambella', color: '#ffa6d5' },
  40: { name: 'zucchero filato', color: '#c6ee52' },
  50: { name: 'barattolo', color: '#ffd43b' },
}

/** Quanto è lunga la mezza diagonale di una casella: da (x, y) della mappa a (destra, fondo) della scena. */
const H = Math.SQRT1_2
export const across = (x: number, y: number) => (x - y) * H
export const deep = (x: number, y: number) => ((ROWS - 1) / 2 - x - y) * H
/** Dal punto della scena a quello della mappa. */
export function fromScene(right: number, back: number): [x: number, y: number] {
  const [u, v] = [right / H, (ROWS - 1) / 2 - back / H]
  return [(v + u) / 2, (v - u) / 2]
}
/** Di quanto è girato, nella scena, chi guarda verso questo spicchio. */
export const heading = (turn: number) => (turn / TURNS) * 2 * Math.PI + Math.PI / 4

export const RAYS = 30
/** Il bordo della luce di una torcia, raggio per raggio: si ferma contro casse e bancarelle. */
export function beamOf(level: ThiefLevel, { x, y, turn }: Pose): [x: number, y: number][] {
  const half = Math.acos(level.wide)
  const middle = (turn / TURNS) * 2 * Math.PI
  return Array.from({ length: RAYS + 1 }, (_, i) => {
    const a = middle + half * ((2 * i) / RAYS - 1)
    const [dx, dy] = [Math.cos(a) * level.range, Math.sin(a) * level.range]
    const free = reach(level, x, y, dx, dy)
    return [x + dx * free, y + dy * free]
  })
}
/** A metà fra due pose, girando dalla parte più corta. */
export function between(a: Pose, b: Pose, part: number): Pose {
  const spin = ((((b.turn - a.turn + TURNS * 1.5) % TURNS) + TURNS) % TURNS) - TURNS / 2
  return { x: a.x + (b.x - a.x) * part, y: a.y + (b.y - a.y) * part, turn: a.turn + spin * part }
}
