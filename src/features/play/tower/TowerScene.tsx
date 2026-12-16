import { CENTER, PEDESTAL_TOP, type Landing, type Prize } from '../../../../shared/tower.ts'
import styles from './TowerScene.module.css'

/** I colori dei premi, uno per tipo. */
export const PRIZE_COLORS = ['#ff8270', '#74ccff', '#ffd43b', '#c6ee52', '#ffa6d5', '#ffa63d', '#b9a5ff', '#7fe0c2']

/** Il ripiano del piedistallo, in alto. */
export const FLOOR = 136
/** Dove sta il fondo del premio che oscilla, appeso alla gru. */
export const HANG = 34

/** Il colore scuro del fianco, sotto il cuscino. */
const shadeOf = (color: string) => `color-mix(in oklab, ${color}, #1d1445 24%)`

/** Le facce dei peluche: occhi a chicco e una bocca diversa per tipo. */
function PrizeFace({ kind, height }: { kind: number; height: number }) {
  // Nella fascia libera tra la cucitura in cima (dove poggia il punto del premio di sopra) e il proprio punto giallo sotto.
  const y = -height + 2.6
  const m = y + 1.4
  const mouths = [
    <path key="smile" d={`M -1.2 ${m - 0.3} Q 0 ${m + 0.7} 1.2 ${m - 0.3}`} className={styles.mouth} />,
    <ellipse key="oh" cx={0} cy={m} rx={0.55} ry={0.7} className={styles.eye} />,
    <path key="cat" d={`M -1.5 ${m - 0.3} q 0.75 0.9 1.5 0 q 0.75 0.9 1.5 0`} className={styles.mouth} />,
    <path key="flat" d={`M -0.9 ${m} L 0.9 ${m}`} className={styles.mouth} />,
  ]
  return (
    <>
      <ellipse cx={-1.9} cy={y} rx={0.55} ry={0.8} className={styles.eye} />
      <ellipse cx={1.9} cy={y} rx={0.55} ry={0.8} className={styles.eye} />
      {mouths[kind % mouths.length]}
    </>
  )
}

/** Le orecchie, dietro al cuscino: a punta (gatto), tonde (orsetto), lunghe (coniglio), o niente. */
function PrizeEars({ kind, width, height, color }: { kind: number; width: number; height: number; color: string }) {
  const style = { fill: color }
  const ear = Math.max(2.5, width / 2 - 3)
  switch (Math.floor(kind / 2) % 4) {
    case 0:
      return (
        <>
          {[-1, 1].map((s) => (
            <path
              key={s}
              d={`M ${s * (ear + 2.2)} ${-height + 1} L ${s * (ear + 0.6)} ${-height - 3.2} L ${s * (ear - 1.6)} ${-height + 1} Z`}
              style={style}
            />
          ))}
        </>
      )
    case 1:
      return (
        <>
          {[-1, 1].map((s) => (
            <circle key={s} cx={s * ear} cy={-height + 0.2} r={1.9} style={style} />
          ))}
        </>
      )
    case 2:
      return (
        <>
          {[-1, 1].map((s) => (
            <ellipse
              key={s}
              cx={s * 1.8}
              cy={-height - 1.8}
              rx={1}
              ry={3}
              style={style}
              transform={`rotate(${s * 14} ${s * 1.8} ${-height})`}
            />
          ))}
        </>
      )
    default:
      return null
  }
}

/**
 * Un premio di peluche, come nel quaderno: un cuscino piatto largo quanto il suo ripiano, col fianco più scuro,
 * la cucitura tratteggiata in cima (il ripiano dove si appoggia il premio dopo) e il punto giallo sotto.
 */
export function PrizeShape({
  prize,
  x,
  bottom,
  tilt = 0,
  dot = true,
  missed = false,
}: {
  prize: Prize
  x: number
  bottom: number
  tilt?: number
  dot?: boolean
  missed?: boolean
}) {
  const { top: width, height } = prize
  const color = PRIZE_COLORS[prize.kind % PRIZE_COLORS.length]!
  const r = Math.min(2.6, height * 0.4)
  return (
    <g transform={`translate(${x} ${bottom}) rotate(${tilt})`}>
      <PrizeEars kind={prize.kind} width={width} height={height} color={color} />
      <rect x={-width / 2} y={-height} width={width} height={height} rx={r} style={{ fill: shadeOf(color) }} />
      <rect x={-width / 2} y={-height} width={width} height={height - 1.5} rx={r} style={{ fill: color }} />
      <line x1={-width / 2 + 1.6} x2={width / 2 - 1.6} y1={-height + 1.4} y2={-height + 1.4} className={styles.stitch} />
      <PrizeFace kind={prize.kind} height={height} />
      {dot && <circle cy={0} r={1.5} className={missed ? styles.missDot : styles.dot} />}
    </g>
  )
}

/** Le stelline sullo sfondo rosa del banco. */
const STARS = [
  [12, 20, 1.6],
  [86, 16, 1.2],
  [18, 64, 1.1],
  [84, 58, 1.7],
  [9, 104, 1.3],
  [92, 96, 1.1],
  [28, 40, 0.9],
  [72, 82, 0.9],
] as const
const star = (cx: number, cy: number, r: number) =>
  `M ${cx} ${cy - r * 2} Q ${cx} ${cy} ${cx + r * 2} ${cy} Q ${cx} ${cy} ${cx} ${cy + r * 2} Q ${cx} ${cy} ${cx - r * 2} ${cy} Q ${cx} ${cy} ${cx} ${cy - r * 2} Z`

type Props = {
  prizes: Prize[]
  /** I premi già sulla torre (ok) e quello caduto, se c'è. */
  landings: Landing[]
  /** Il premio che oscilla appeso alla gru. */
  swinging?: { prize: Prize; x: number } | null
  /** Il premio che sta cadendo: da 0 (appena lasciato) a 1 (arrivato). */
  falling?: { index: number; progress: number } | null
  label: string
  className?: string
  /** Disegna il premio caduto inclinato sul bordo, fermo un istante prima del crollo. */
  frozenMiss?: boolean
  /** Solo un pezzo del disegno (per lo schemino) e il premio appeso più in basso. */
  viewBox?: string
  hang?: number
}

/** Dove sta il fondo di ogni premio sulla torre. */
export const bottomsOf = (prizes: Prize[], count: number) => {
  const bottoms: number[] = []
  let y = FLOOR
  for (let i = 0; i < count; i++) {
    bottoms.push(y)
    y -= prizes[i]!.height
  }
  return bottoms
}

/** La gru della fiera, il piedistallo e la torre. */
export function TowerScene({
  prizes,
  landings,
  swinging = null,
  falling = null,
  label,
  className,
  frozenMiss = false,
  viewBox = '0 0 100 150',
  hang = HANG,
}: Props) {
  const bottoms = bottomsOf(prizes, landings.length)
  const missIndex = landings.findIndex((l) => !l.ok)
  return (
    <svg viewBox={viewBox} className={`${styles.scene} ${className ?? ''}`} role="img" aria-label={label}>
      <rect width={100} height={150} className={styles.back} />
      {STARS.map(([cx, cy, r]) => (
        <path key={`${cx},${cy}`} d={star(cx, cy, r)} className={styles.star} />
      ))}
      <rect x={0} y={2} width={100} height={3} className={styles.rail} />
      <rect x={CENTER - PEDESTAL_TOP / 2} y={FLOOR} width={PEDESTAL_TOP} height={16} rx={2.4} className={styles.pedestalSide} />
      <rect x={CENTER - PEDESTAL_TOP / 2} y={FLOOR} width={PEDESTAL_TOP} height={4.5} rx={2.2} className={styles.pedestal} />
      {landings.map((landing, i) => {
        const prize = prizes[i]!
        const isFalling = falling?.index === i
        const missed = !landing.ok
        if (isFalling) {
          // Cade dritto fino al ripiano; se lì sotto c'è il vuoto, scivola giù dal bordo girandosi.
          const p = falling.progress
          const land = Math.min(1, p / 0.45)
          const y = HANG + (bottoms[i]! - HANG) * land * land
          if (!missed || p <= 0.45) return <PrizeShape key={i} prize={prize} x={landing.x} bottom={y} />
          const after = (p - 0.45) / 0.55
          const side = Math.sign(landing.x - (i === 0 ? CENTER : landings[i - 1]!.x)) || 1
          return (
            <PrizeShape
              key={i}
              prize={prize}
              x={landing.x + side * 14 * after}
              bottom={bottoms[i]! + 160 * after * after}
              tilt={side * 120 * after}
              missed
            />
          )
        }
        if (missed) {
          if (!frozenMiss) return null
          const side = Math.sign(landing.x - (i === 0 ? CENTER : landings[i - 1]!.x)) || 1
          return <PrizeShape key={i} prize={prize} x={landing.x} bottom={bottoms[i]!} tilt={side * 22} missed />
        }
        return <PrizeShape key={i} prize={prize} x={landing.x} bottom={bottoms[i]!} />
      })}
      {missIndex >= 0 && frozenMiss && <circle cx={landings[missIndex]!.x} cy={bottoms[missIndex]!} r={3.4} className={styles.missRing} />}
      {swinging && (
        <g>
          <line x1={swinging.x} x2={swinging.x} y1={5} y2={hang - swinging.prize.height - 2} className={styles.rope} />
          <path
            d={`M ${swinging.x - 4} ${hang - swinging.prize.height - 2} L ${swinging.x + 4} ${hang - swinging.prize.height - 2} L ${swinging.x + 2.5} ${hang - swinging.prize.height + 1} M ${swinging.x - 4} ${hang - swinging.prize.height - 2} L ${swinging.x - 2.5} ${hang - swinging.prize.height + 1}`}
            className={styles.claw}
          />
          <PrizeShape prize={swinging.prize} x={swinging.x} bottom={hang} />
        </g>
      )}
    </svg>
  )
}
