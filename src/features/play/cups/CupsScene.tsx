import { useId, type ReactNode } from 'react'
import { answerStart, cupsAfter, LEAD_MS, LIFT_MS, SHOW_MS, swapsStart, type CupsView, type Slot } from '../../../../shared/cups.ts'
import styles from './CupsScene.module.css'

/** I tre posti sul tavolo e la riga dove poggiano i cilindri. */
export const SLOT_X = [17, 50, 83]
const BASE_Y = 50
/** I cilindri e i premi sono il 18% più grandi del disegno di base: si vedono e si toccano meglio. */
const SIZE = 1.18
const LIFT = 19 * SIZE

/** Il solo tavolo (per la partita a tutto schermo): da qui in giù, il resto è la fiera disegnata dietro. */
const BARE_TOP = 24
/** Sotto il tavolo, il banco a strisce: continua fino in fondo allo schermo (anche sotto l'area dei gesti). */
const BARE_BOTTOM = 76

/** Dove iniziano e finiscono i cilindri toccabili, in percentuale dell'altezza della scena. */
export const slotBand = (mode: 'tall' | 'short' | 'bare') => {
  const top = mode === 'tall' ? TALL_TOP : mode === 'bare' ? BARE_TOP : 0
  const bottom = mode === 'bare' ? BARE_BOTTOM : 66
  const height = bottom - top
  const cupTop = BASE_Y - 26 * SIZE
  const cupBottom = BASE_Y + 4 * SIZE
  return { top: `${((cupTop - top) / height) * 100}%`, bottom: `${((bottom - cupBottom) / height) * 100}%` }
}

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
    return { ...pose, x: SLOT_X[slot]! + (SLOT_X[to]! - SLOT_X[slot]!) * p, y: BASE_Y + front * 7 * lift, scale: 1 + front * 0.1 * lift }
  })
  return { poses, lift: 0 }
}

/** La stella da trovare, con la sua faccina. */
export const Star = ({ x, y, size = 1 }: { x: number; y: number; size?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path
      d="M 0 -5.2 L 1.6 -1.7 L 5.2 -1.5 L 2.4 0.9 L 3.2 4.6 L 0 2.6 L -3.2 4.6 L -2.4 0.9 L -5.2 -1.5 L -1.6 -1.7 Z"
      className={styles.star}
    />
    <Face y={0} />
  </g>
)
/** Il cuore, il secondo premio. */
export const Heart = ({ x, y, size = 1 }: { x: number; y: number; size?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path
      d="M 0 4.6 C -6.2 0.2, -4.8 -5.2, -1.6 -4.4 C -0.6 -4.1, 0 -3.2, 0 -2.6 C 0 -3.2, 0.6 -4.1, 1.6 -4.4 C 4.8 -5.2, 6.2 0.2, 0 4.6 Z"
      className={styles.heart}
    />
    <Face y={-0.9} />
  </g>
)
/** Occhietti e sorriso, come i personaggi dell'app. */
const Face = ({ y }: { y: number }) => (
  <>
    <ellipse cx={-1.2} cy={y - 0.2} rx={0.42} ry={0.55} className={styles.ink} />
    <ellipse cx={1.2} cy={y - 0.2} rx={0.42} ry={0.55} className={styles.ink} />
    <path d={`M -0.75 ${y + 0.85} Q 0 ${y + 1.55} 0.75 ${y + 0.85}`} className={styles.smile} />
  </>
)

/** Il fianco in ombra del cilindro, a destra. */
const CROWN_SHADE = 'M 4.6 -20.8 L 8.25 -20.2 L 7.4 -0.6 Q 6.3 0.6 4.2 1.05 Z'
const CROWN = 'M -7.4 -0.6 L -8.2 -20 A 8.2 2.4 0 0 1 8.2 -20 L 7.4 -0.6 A 7.4 2 0 0 1 -7.4 -0.6 Z'

/** Un cappello a cilindro rosso: tesa larga, fascia gialla col rombo, il lucido a sinistra e l'ombra a destra. */
function Cup({ pose, lift }: { pose: Pose; lift: number }) {
  return (
    <g transform={`translate(${pose.x} ${pose.y - lift * LIFT}) scale(${pose.scale * SIZE})`}>
      <ellipse cx={0} cy={0} rx={11.5} ry={3.3} className={styles.brim} />
      <ellipse cx={0} cy={-0.5} rx={9.6} ry={2.3} className={styles.brimTop} />
      <path d={CROWN} className={styles.crown} />
      <path d={CROWN_SHADE} className={styles.crownShade} />
      <path d="M -5.5 -17.6 L -5.1 -8.6" className={styles.gloss} />
      <path d="M -7.55 -6.6 A 7.55 2 0 0 0 7.55 -6.6 L 7.45 -3.1 A 7.45 2 0 0 1 -7.45 -3.1 Z" className={styles.band} />
      <path d="M 0 -4.4 L 1.3 -2.85 L 0 -1.3 L -1.3 -2.85 Z" className={styles.gem} />
      <path d={CROWN} className={styles.outline} />
      <ellipse cx={0} cy={-20} rx={8.2} ry={2.4} className={styles.top} />
      <ellipse cx={-1.2} cy={-20.4} rx={4.6} ry={1} className={styles.topGloss} />
    </g>
  )
}

/** Le lampadine: sotto le punte del tendone e sul filo che pende davanti al cielo. */
const AWNING_BULBS = Array.from({ length: 10 }, (_, i) => 5 + i * 10)
const STRING_BULBS = Array.from({ length: 12 }, (_, i) => {
  const x = 4 + i * 8.4
  const t = ((x % 50) - 25) / 25
  return { x, y: 15.6 - 3.4 * t * t }
})
/** Le stelline nel cielo e le tende lontane della fiera, con la bandierina in cima. */
const SPARKS = [
  [8, 20, 1],
  [31, 18.5, 0.7],
  [47, 22, 0.6],
  [66, 19, 0.8],
  [90, 21.5, 1],
  [20, 27, 0.5],
  [80, 28, 0.5],
] as const
const TENTS = [
  { x: 14, w: 22, peak: 19, flag: '#ffd43b' },
  { x: 86, w: 22, peak: 18.5, flag: '#ff8270' },
  { x: 50, w: 26, peak: 21.5, flag: '#74ccff' },
]
const sparkle = (cx: number, cy: number, r: number) =>
  `M ${cx} ${cy - r * 2} Q ${cx} ${cy} ${cx + r * 2} ${cy} Q ${cx} ${cy} ${cx} ${cy + r * 2} Q ${cx} ${cy} ${cx - r * 2} ${cy} Q ${cx} ${cy} ${cx} ${cy - r * 2} Z`

/** Nella scena alta il cielo sale fin qui: c'è posto per la ruota panoramica, la luna e i palloncini. */
const TALL_TOP = -44
/** Le stelline in più del cielo alto. */
const TALL_SPARKS = [
  [6, -24, 0.9],
  [22, -36, 0.7],
  [44, -26, 1],
  [58, -38, 0.6],
  [70, -9, 0.8],
  [94, -6, 0.7],
  [52, 6, 0.6],
  [8, 6, 0.7],
] as const
const WHEEL = { x: 30, y: 1, r: 17 }
const GONDOLAS = ['#ff8270', '#ffd43b', '#74ccff', '#c6ee52', '#ffa6d5', '#ffa63d', '#b9a5ff', '#7fe0c2']
const BALLOONS = [
  { x: 11, y: -12, color: '#ff8270', delay: 0 },
  { x: 66, y: -20, color: '#ffd43b', delay: -1.4 },
  { x: 91, y: 6, color: '#74ccff', delay: -2.6 },
]

/** La ruota panoramica lontana: gira piano, con le cabine colorate sul bordo. */
function Wheel() {
  const { x, y, r } = WHEEL
  return (
    <>
      <path d={`M ${x - 9} 40 L ${x} ${y} L ${x + 9} 40`} className={styles.wheelLeg} />
      <g className={styles.wheel}>
        <circle cx={x} cy={y} r={r} className={styles.wheelRim} />
        <circle cx={x} cy={y} r={r * 0.62} className={styles.wheelRim} />
        {GONDOLAS.map((color, i) => {
          const a = (i * Math.PI) / 4
          return (
            <g key={color}>
              <line x1={x} y1={y} x2={x + r * Math.cos(a)} y2={y + r * Math.sin(a)} className={styles.wheelSpoke} />
              <circle cx={x + r * Math.cos(a)} cy={y + r * Math.sin(a)} r={1.7} fill={color} className={styles.gondola} />
            </g>
          )
        })}
      </g>
      <circle cx={x} cy={y} r={1.4} className={styles.wheelHub} />
    </>
  )
}

/** Il cielo alto: la luna, la ruota panoramica e i palloncini che ondeggiano. */
function Night({ glow }: { glow: string }) {
  return (
    <>
      <circle cx={84} cy={-15} r={9} fill={`url(#${glow})`} />
      <circle cx={84} cy={-15} r={4.6} className={styles.moon} />
      <circle cx={82.4} cy={-16.2} r={0.9} className={styles.crater} />
      <circle cx={85.6} cy={-13.6} r={0.6} className={styles.crater} />
      {TALL_SPARKS.map(([x, y, r], i) => (
        <path key={`${x},${y}`} d={sparkle(x, y, r)} className={styles.spark} style={{ animationDelay: `${-i * 0.45}s` }} />
      ))}
      <Wheel />
      {BALLOONS.map((b) => (
        <g key={b.x} className={styles.balloon} style={{ animationDelay: `${b.delay}s` }}>
          <path d={`M ${b.x} ${b.y + 4.2} q -1.2 3 0.4 5.5 t -0.4 5`} className={styles.string} />
          <ellipse cx={b.x} cy={b.y} rx={3.4} ry={4.2} fill={b.color} className={styles.balloonBody} />
          <path
            d={`M ${b.x - 0.7} ${b.y + 4.1} L ${b.x + 0.7} ${b.y + 4.1} L ${b.x} ${b.y + 5} Z`}
            fill={b.color}
            className={styles.balloonBody}
          />
          <ellipse cx={b.x - 1.2} cy={b.y - 1.6} rx={0.8} ry={1.3} className={styles.balloonGloss} />
        </g>
      ))}
    </>
  )
}

/**
 * Il banco di sera: cielo viola, tende lontane, lucine e il tendone a strisce con le lampadine.
 * Le stelline brillano e le lampadine si accendono a turno. Nella scena alta il tendone sta in cima.
 */
function Stall({ sky, glow, tall }: { sky: string; glow: string; tall: boolean }) {
  const top = tall ? TALL_TOP : 0
  return (
    <>
      <rect x={0} y={top} width={100} height={66 - top} fill={`url(#${sky})`} />
      {tall && <Night glow={glow} />}
      {SPARKS.map(([x, y, r], i) => (
        <path key={`${x},${y}`} d={sparkle(x, y, r)} className={styles.spark} style={{ animationDelay: `${-i * 0.7}s` }} />
      ))}
      {TENTS.map((t) => (
        <g key={t.x}>
          <path d={`M ${t.x} ${t.peak - 3.5} L ${t.x} ${t.peak}`} className={styles.flagPole} />
          <path
            d={`M ${t.x} ${t.peak - 3.5} L ${t.x + 3} ${t.peak - 2.6} L ${t.x} ${t.peak - 1.7} Z`}
            fill={t.flag}
            className={`${styles.flag} ${styles.wave}`}
          />
          <path d={`M ${t.x - t.w / 2} 40 L ${t.x} ${t.peak} L ${t.x + t.w / 2} 40 Z`} className={styles.tent} />
          <path d={`M ${t.x} ${t.peak} L ${t.x - 3} 40 M ${t.x} ${t.peak} L ${t.x + 3} 40`} className={styles.tentSeam} />
        </g>
      ))}
      <g transform={`translate(0 ${top})`}>
        <path d="M 0 12.2 Q 25 19 50 12.2 Q 75 19 100 12.2" className={styles.wire} />
        {STRING_BULBS.map((b, i) => (
          <g key={b.x}>
            <circle cx={b.x} cy={b.y + 1} r={2.6} fill={`url(#${glow})`} className={i % 2 ? styles.blinkLate : styles.blink} />
            <circle cx={b.x} cy={b.y + 1} r={0.95} className={styles.bulb} />
          </g>
        ))}
        <rect x={0} y={0} width={100} height={8} className={styles.awningBack} />
        {Array.from({ length: 10 }, (_, i) => (
          <path
            key={i}
            d={`M ${i * 10} 1.8 L ${i * 10 + 10} 1.8 L ${i * 10 + 10} 7.4 A 5 3.2 0 0 1 ${i * 10} 7.4 Z`}
            className={i % 2 ? styles.awningLight : styles.awning}
          />
        ))}
        <rect x={-1} y={0} width={102} height={2.2} rx={0.6} className={styles.awningTop} />
        {AWNING_BULBS.map((x, i) => (
          <g key={x}>
            <circle cx={x} cy={10.6} r={2.3} fill={`url(#${glow})`} className={i % 2 ? styles.blink : styles.blinkLate} />
            <circle cx={x} cy={10.6} r={0.8} className={styles.bulb} />
          </g>
        ))}
      </g>
    </>
  )
}

/** Il banco sotto il tavolo, a strisce come il tendone: scende oltre il disegno fino in fondo allo schermo. */
function Counter({ shade }: { shade: string }) {
  const stripes = Array.from({ length: 12 }, (_, i) => 3 + i * 7.83)
  return (
    <g>
      {stripes.map((x, i) => (
        <rect key={x} x={x} y={64} width={7.83} height={120} className={i % 2 ? styles.skirtLight : styles.skirtDark} />
      ))}
      {/* Il piano del tavolo sporge: sotto, sul banco, fa ombra. */}
      <rect x={3} y={64} width={94} height={9} fill={`url(#${shade})`} />
      <path d="M 3 64 L 3 184 M 97 64 L 97 184" className={styles.skirtEdge} />
    </g>
  )
}

/** Il tavolo: cornice di legno dorato, il panno verde con la cucitura e i tre posti; davanti il bordo con le borchie. */
function Table({ felt }: { felt: string }) {
  return (
    <>
      <path d="M 6.2 28.6 L 93.8 28.6 Q 96 28.6 96.4 30.8 L 100 58.4 L 0 58.4 L 3.6 30.8 Q 4 28.6 6.2 28.6 Z" className={styles.frame} />
      <path d="M 6.6 29.5 L 93.4 29.5" className={styles.frameLip} />
      <path
        d="M 10 31 L 90 31 Q 91 31 91.3 32 L 95.4 54.8 Q 95.5 55.8 94.4 55.8 L 5.6 55.8 Q 4.5 55.8 4.6 54.8 L 8.7 32 Q 9 31 10 31 Z"
        fill={`url(#${felt})`}
        className={styles.felt}
      />
      <path d="M 11.2 32.7 L 88.8 32.7 L 92.9 54.2 L 7.1 54.2 Z" className={styles.stitch} />
      {SLOT_X.map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={BASE_Y} rx={11.8 * SIZE} ry={3.7 * SIZE} className={styles.spot} />
          <ellipse cx={x} cy={BASE_Y} rx={12.6 * SIZE} ry={4.2 * SIZE} className={styles.spotRing} />
        </g>
      ))}
      <rect x={0} y={58.4} width={100} height={7.6} className={styles.front} />
      <rect x={0} y={63.6} width={100} height={2.4} className={styles.frontDark} />
      <path d="M 0 58.4 L 100 58.4" className={styles.frontLine} />
      {[6, 14, 22, 30, 38, 62, 70, 78, 86, 94].map((x) => (
        <circle key={x} cx={x} cy={61} r={0.6} className={styles.rivet} />
      ))}
      <path d="M 50 58.8 L 52.2 61 L 50 63.2 L 47.8 61 Z" className={styles.gem} />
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
  /** La scena alta: più cielo sopra il banco (ruota panoramica, luna, palloncini). */
  tall?: boolean
  /** Solo il tavolo e i cilindri, senza cielo né angoli tondi: per la partita, davanti alla fiera disegnata a parte. */
  bare?: boolean
}

/** Il banco della fiera di sera, il tavolo col panno verde, i premi e i tre cappelli a cilindro. */
export function CupsScene({ view, poses, lift, label, marks, className, tall = false, bare = false }: Props) {
  const liftOf = (cup: Slot) => (typeof lift === 'number' ? lift : lift(cup))
  const ordered = [...poses].sort((a, b) => a.y - b.y)
  // Ogni disegno ha i suoi sfumati: nella stessa pagina ce ne possono essere tanti (schemino, confronto).
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  return (
    <svg
      viewBox={bare ? `0 ${BARE_TOP} 100 ${BARE_BOTTOM - BARE_TOP}` : tall ? `0 ${TALL_TOP} 100 ${66 - TALL_TOP}` : '0 0 100 66'}
      className={`${styles.scene} ${bare ? styles.bare : ''} ${className ?? ''}`}
      role="img"
      aria-label={label}
    >
      <defs>
        <linearGradient id={`sky${id}`} x1={0} y1={0} x2={0} y2={1}>
          <stop offset="0%" stopColor="#21175a" />
          <stop offset="100%" stopColor="#5140b0" />
        </linearGradient>
        <radialGradient id={`glow${id}`}>
          <stop offset="0%" stopColor="#ffe680" stopOpacity={0.7} />
          <stop offset="100%" stopColor="#ffd43b" stopOpacity={0} />
        </radialGradient>
        <linearGradient id={`felt${id}`} x1={0} y1={0} x2={0} y2={1}>
          <stop offset="0%" stopColor="#0f8a7b" />
          <stop offset="100%" stopColor="#0a6c61" />
        </linearGradient>
        <linearGradient id={`shade${id}`} x1={0} y1={0} x2={0} y2={1}>
          <stop offset="0%" stopColor="#120a33" stopOpacity={0.6} />
          <stop offset="100%" stopColor="#120a33" stopOpacity={0} />
        </linearGradient>
      </defs>
      {!bare && <Stall sky={`sky${id}`} glow={`glow${id}`} tall={tall} />}
      {bare && <Counter shade={`shade${id}`} />}
      <Table felt={`felt${id}`} />
      {marks}
      {poses.map((pose) => {
        // L'ombra sul tavolo: si stringe e sbiadisce quando il cilindro si alza.
        const up = liftOf(pose.cup)
        return (
          <ellipse
            key={`s${pose.cup}`}
            cx={pose.x}
            cy={pose.y + 1}
            rx={(11.5 - 3.5 * up) * pose.scale * SIZE}
            ry={(3.2 - 0.9 * up) * SIZE}
            opacity={1 - 0.5 * up}
            className={styles.shadow}
          />
        )
      })}
      {poses.map((pose) => {
        if (liftOf(pose.cup) <= 0) return null
        const i = view.prizes.indexOf(pose.cup)
        if (i < 0) return null
        return i === 0 ? (
          <Star key={`p${pose.cup}`} x={pose.x} y={BASE_Y - 4.6 * SIZE} size={1.15 * SIZE} />
        ) : (
          <Heart key={`p${pose.cup}`} x={pose.x} y={BASE_Y - 4.6 * SIZE} size={1.15 * SIZE} />
        )
      })}
      {ordered.map((pose) => (
        <Cup key={pose.cup} pose={pose} lift={liftOf(pose.cup)} />
      ))}
    </svg>
  )
}
