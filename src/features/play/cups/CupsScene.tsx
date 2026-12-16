import type { ReactNode } from 'react'
import { answerStart, cupsAfter, LEAD_MS, LIFT_MS, SHOW_MS, swapsStart, type CupsView, type Slot } from '../../../../shared/cups.ts'
import styles from './CupsScene.module.css'

/** I tre posti sul tavolo e la riga dove poggiano i cilindri. */
export const SLOT_X = [20, 50, 80]
const BASE_Y = 50
const LIFT = 19

export type Pose = { cup: Slot; x: number; y: number; scale: number }

const ease = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2)

/**
 * Dove sono i cilindri a quel momento del giro e quanto sono alzati (0–1). Durante uno scambio
 * uno dei due passa davanti e l'altro dietro, così si capisce chi va dove.
 */
export function posesAt(view: CupsView, ms: number): { poses: Pose[]; lift: number } {
  const start = swapsStart()
  const still = (k: number): Pose[] => cupsAfter(view.swaps, k).map((cup, slot) => ({ cup, x: SLOT_X[slot]!, y: BASE_Y, scale: 1 }))
  if (ms < start) {
    const t = ms - LEAD_MS
    const lift = t < 0 ? 0 : t < LIFT_MS ? t / LIFT_MS : t > SHOW_MS - LIFT_MS ? Math.max(0, (SHOW_MS - t) / LIFT_MS) : 1
    return { poses: still(0), lift }
  }
  if (ms >= answerStart(view)) return { poses: still(view.swaps.length), lift: 0 }
  const step = view.swapMs + view.gapMs
  const k = Math.floor((ms - start) / step)
  const p = ease(Math.min(1, (ms - start - k * step) / view.swapMs))
  const [a, b] = view.swaps[k]!
  const poses = still(k).map((pose, slot) => {
    if (slot !== a && slot !== b) return pose
    const to = slot === a ? b : a
    const front = slot === a ? 1 : -1
    const lift = Math.sin(Math.PI * p)
    return { ...pose, x: SLOT_X[slot]! + (SLOT_X[to]! - SLOT_X[slot]!) * p, y: BASE_Y + front * 5 * lift, scale: 1 + front * 0.08 * lift }
  })
  return { poses, lift: 0 }
}

export const Star = ({ x, y, size = 1 }: { x: number; y: number; size?: number }) => (
  <path
    transform={`translate(${x} ${y}) scale(${size})`}
    d="M 0 -5 L 1.5 -1.6 L 5 -1.5 L 2.3 0.8 L 3.1 4.4 L 0 2.4 L -3.1 4.4 L -2.3 0.8 L -5 -1.5 L -1.5 -1.6 Z"
    className={styles.star}
  />
)
export const Heart = ({ x, y, size = 1 }: { x: number; y: number; size?: number }) => (
  <path
    transform={`translate(${x} ${y}) scale(${size})`}
    d="M 0 4.4 C -6 0, -4.6 -5, -1.6 -4.2 C -0.6 -3.9, 0 -3, 0 -2.4 C 0 -3, 0.6 -3.9, 1.6 -4.2 C 4.6 -5, 6 0, 0 4.4 Z"
    className={styles.heart}
  />
)

/** Un cilindro rosso con la fascia gialla, visto un po' dall'alto. */
function Cup({ pose, lift }: { pose: Pose; lift: number }) {
  return (
    <g transform={`translate(${pose.x} ${pose.y - lift * LIFT}) scale(${pose.scale})`}>
      <path d="M -9 0 L -7.5 -21 L 7.5 -21 L 9 0 Z" className={styles.body} />
      <ellipse cx={0} cy={0} rx={9} ry={2.6} className={styles.rim} />
      <path d="M -8.4 -9 L -8.1 -13 L 8.1 -13 L 8.4 -9 Z" className={styles.band} />
      <ellipse cx={0} cy={-21} rx={7.5} ry={2.2} className={styles.top} />
    </g>
  )
}

/** Le lucine appese sotto il tendone: un filo che pende un po' e le lampadine colorate. */
const BULB_COLORS = ['#ffd43b', '#ff8270', '#74ccff', '#c6ee52']
const BULBS = Array.from({ length: 11 }, (_, i) => {
  const x = 5 + i * 9
  const t = (x - 50) / 50
  return { x, y: 17.5 - 3.5 * (1 - t * t), color: BULB_COLORS[i % BULB_COLORS.length]! }
})
/** Le assi del tavolo, viste in prospettiva: più strette in fondo. */
const PLANKS = [42, 48.5, 54.5]
const edgeAt = (y: number) => 3 - (3 * (y - 36)) / 24

/** Il banco della fiera dietro al tavolo: il tendone a strisce, le lucine, la parete e i pali. */
function Stall() {
  return (
    <>
      <rect width={100} height={40} className={styles.wall} />
      {[0, 1, 2, 3, 4].map((i) => (
        <rect key={i} x={10 + i * 20} y={0} width={10} height={40} className={styles.wallStripe} />
      ))}
      <path d="M 0 13 Q 50 21 100 13" className={styles.wire} />
      {BULBS.map((b) => (
        <g key={b.x}>
          <circle cx={b.x} cy={b.y + 1.6} r={2.6} fill={b.color} className={styles.glow} />
          <rect x={b.x - 0.6} y={b.y - 0.3} width={1.2} height={0.9} className={styles.socket} />
          <circle cx={b.x} cy={b.y + 1.6} r={1.2} fill={b.color} className={styles.bulb} />
        </g>
      ))}
      {Array.from({ length: 10 }, (_, i) => (
        <path
          key={i}
          d={`M ${i * 10} 0 L ${i * 10 + 10} 0 L ${i * 10 + 10} 7 A 5 3.4 0 0 1 ${i * 10} 7 Z`}
          className={i % 2 ? styles.awningLight : styles.awning}
        />
      ))}
      <rect x={0} y={0} width={100} height={1.6} className={styles.awningTop} />
      {[2.5, 97.5].map((x) => (
        <rect key={x} x={x - 1.4} y={8} width={2.8} height={30} rx={1} className={styles.pole} />
      ))}
    </>
  )
}

/** Il tavolo di legno: il piano con le assi e il bordo davanti. */
function Table() {
  return (
    <>
      <path d="M 3 36 L 97 36 L 100 60 L 0 60 Z" className={styles.wood} />
      {PLANKS.map((y) => (
        <line key={y} x1={edgeAt(y)} x2={100 - edgeAt(y)} y1={y} y2={y} className={styles.plank} />
      ))}
      {[
        [24, 36, 42],
        [71, 36, 42],
        [12, 42, 48.5],
        [52, 42, 48.5],
        [86, 42, 48.5],
        [33, 48.5, 54.5],
        [66, 48.5, 54.5],
        [18, 54.5, 60],
        [80, 54.5, 60],
      ].map(([x, y1, y2]) => (
        <line key={`${x},${y1}`} x1={x} x2={x} y1={y1} y2={y2} className={styles.plank} />
      ))}
      <path d="M 9 39 q 6 -1.2 12 0 M 58 45.5 q 7 -1.4 14 0 M 40 51.5 q 5 1.2 10 0 M 76 57.5 q 6 -1.2 12 0" className={styles.grain} />
      <rect x={0} y={60} width={100} height={6} className={styles.woodEdge} />
      <rect x={0} y={60} width={100} height={0.8} className={styles.woodLip} />
    </>
  )
}

type Props = {
  view: CupsView
  poses: Pose[]
  /** Quanto sono alzati i cilindri (0–1); per cilindro se serve alzarne solo alcuni. */
  lift: number | ((cup: Slot) => number)
  label: string
  /** Segni sotto i posti (le scelte), disegnati sul tavolo. */
  marks?: ReactNode
  className?: string
}

/** Il banco della fiera, il tavolo di legno con i premi e i tre cilindri. */
export function CupsScene({ view, poses, lift, label, marks, className }: Props) {
  const liftOf = (cup: Slot) => (typeof lift === 'number' ? lift : lift(cup))
  const ordered = [...poses].sort((a, b) => a.y - b.y)
  return (
    <svg viewBox="0 0 100 66" className={`${styles.scene} ${className ?? ''}`} role="img" aria-label={label}>
      <Stall />
      <Table />
      {marks}
      {poses.map((pose) => {
        // L'ombra sul tavolo: si stringe e sbiadisce quando il cilindro si alza.
        const up = liftOf(pose.cup)
        return (
          <ellipse
            key={`s${pose.cup}`}
            cx={pose.x}
            cy={pose.y + 1}
            rx={(10.5 - 3 * up) * pose.scale}
            ry={2.8 - 0.8 * up}
            opacity={1 - 0.5 * up}
            className={styles.shadow}
          />
        )
      })}
      {poses.map((pose) => {
        if (liftOf(pose.cup) <= 0) return null
        const i = view.prizes.indexOf(pose.cup)
        if (i < 0) return null
        return i === 0 ? <Star key={`p${pose.cup}`} x={pose.x} y={BASE_Y - 4} /> : <Heart key={`p${pose.cup}`} x={pose.x} y={BASE_Y - 4} />
      })}
      {ordered.map((pose) => (
        <Cup key={pose.cup} pose={pose} lift={liftOf(pose.cup)} />
      ))}
    </svg>
  )
}
