import { memo, useId, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import styles from './NightFair.module.css'

/*
 * La fiera di sera, a tutto schermo, per i giochi che si giocano al banco (Sotto il cilindro, Luci nella notte).
 * Il tendone parte subito sotto il tempo, il cielo arriva ai bordi e in fondo allo schermo, e in basso,
 * all'altezza dei pollici, sta il gioco (il tavolo, l'insegna). Le istruzioni sono il cartello appeso al tendone.
 *
 * Il disegno di sfondo è largo 100 unità e alto quanto serve a riempire lo spazio: lo zero è il fondo dello
 * schermo e si sale con le y negative. Il cielo si dispone fra il tendone e il gioco, qualunque sia lo schermo.
 *
 * Quello che si muove (la ruota, le lucine, i palloncini) sta in un disegno suo, sopra allo sfondo: così lo sposta la
 * scheda grafica. Se fosse dentro lo sfondo, il telefono dovrebbe ridisegnarlo e sfocarlo tutto a ogni fotogramma.
 */

type Props = {
  /** Il gioco, in basso: decide lui quanto è alto. */
  children: ReactNode
  /** Le istruzioni sul cartello appeso al tendone. */
  sign: ReactNode
  /** Di quante unità (su 100 di larghezza) il terreno della fiera sta sotto l'inizio del gioco: lì dietro sparisce. */
  groundInset?: number
  /** Quanto spazio sopra il gioco serve al gioco stesso (i cilindri che si alzano): la ruota sta più su. */
  reach?: number
  /**
   * Per i giochi con un pezzo di banco in fondo: quante unità sopra il fondo del gioco poggiano le tende lontane
   * e comincia il terreno, così si vedono fra il gioco e il banco. Se manca, il terreno comincia dietro il gioco.
   */
  floor?: number
  /**
   * Il gioco occupa tutto lo spazio sotto il cartello (le mappe), invece di essere alto quanto serve a lui.
   * Sotto la fiera lo schermo resta libero: le giostre sfumano nel viola del fondo, senza una riga di taglio.
   */
  fill?: boolean
  /** false: dietro resta solo il cielo, senza giostre né tende, per i giochi che riempiono lo schermo da soli. */
  rides?: boolean
}

/** Quanto è grande lo spazio, in unità del disegno (100 di larghezza). */
function useUnits() {
  const ref = useRef<HTMLDivElement>(null)
  const ground = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ height: 170, foot: 40, pad: 0, unit: 3.75 })
  useLayoutEffect(() => {
    const stage = ref.current
    const foot = ground.current
    if (!stage || !foot) return
    const measure = () => {
      const width = stage.clientWidth || 1
      const unit = width / 100
      // pad: lo spazio sotto il gioco (l'area dei gesti di sistema), che il disegno copre comunque.
      const pad = stage.clientHeight - (foot.offsetTop + foot.offsetHeight)
      setSize({ height: stage.clientHeight / unit, foot: foot.offsetHeight / unit, pad: pad / unit, unit })
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(stage)
    observer.observe(foot)
    return () => observer.disconnect()
  }, [])
  return { ref, ground, ...size }
}

const sparkle = (cx: number, cy: number, r: number) =>
  `M ${cx} ${cy - r * 2} Q ${cx} ${cy} ${cx + r * 2} ${cy} Q ${cx} ${cy} ${cx} ${cy + r * 2} Q ${cx} ${cy} ${cx - r * 2} ${cy} Q ${cx} ${cy} ${cx} ${cy - r * 2} Z`

/** Le stelline, in frazioni del cielo libero (x da 0 a 100, y da 0 = sotto il cartello a 1 = l'orizzonte). */
const SPARKS = [
  [6, 0.08, 1],
  [93, 0.05, 0.8],
  [48, 0.3, 0.7],
  [70, 0.12, 0.9],
  [16, 0.55, 0.6],
  [60, 0.62, 0.7],
  [97, 0.45, 0.6],
  [38, 0.08, 0.6],
  [80, 0.78, 0.5],
] as const
const GONDOLAS = ['#ff8270', '#ffd43b', '#74ccff', '#c6ee52', '#ffa6d5', '#ffa63d', '#b9a5ff', '#7fe0c2']
const BUNTING = ['#ffd43b', '#ff8270', '#74ccff', '#c6ee52', '#ffa6d5', '#b9a5ff', '#ffa63d']

type LayerProps = { x: number; y: number; w: number; h: number; className?: string; delay?: number; children: ReactNode }
/** Un pezzo di scena per conto suo, nelle stesse unità dello sfondo: qui si può muovere senza ridisegnare il resto. */
const Layer = ({ x, y, w, h, className = '', delay, children }: LayerProps) => (
  <svg
    viewBox={`${x} ${y} ${w} ${h}`}
    className={`${styles.layer} ${className}`}
    style={{
      left: `calc(var(--u) * ${x})`,
      bottom: `calc(var(--u) * ${-y - h})`,
      width: `calc(var(--u) * ${w})`,
      height: `calc(var(--u) * ${h})`,
      animationDelay: delay === undefined ? undefined : `${delay}s`,
    }}
  >
    {children}
  </svg>
)

/** La ruota panoramica: gira piano, con le sue cabine colorate. Le gambe stanno nello sfondo. */
function Wheel({ x, y, r, soft }: { x: number; y: number; r: number; soft: string }) {
  const half = r * 1.16 + 1
  return (
    <Layer x={x - half} y={y - half} w={half * 2} h={half * 2} className={styles.wheel}>
      <g filter={soft} className={styles.far}>
        <circle cx={x} cy={y} r={r} className={styles.wheelRim} />
        <circle cx={x} cy={y} r={r * 0.62} className={styles.wheelRim} />
        {GONDOLAS.map((color, i) => {
          const a = (i * Math.PI) / 4
          const gx = x + r * Math.cos(a)
          const gy = y + r * Math.sin(a)
          return (
            <g key={color}>
              <line x1={x} y1={y} x2={gx} y2={gy} className={styles.wheelSpoke} />
              <circle cx={gx} cy={gy} r={0.7} className={styles.wheelBulb} />
              <rect x={gx - r * 0.1} y={gy} width={r * 0.2} height={r * 0.14} rx={r * 0.04} fill={color} className={styles.gondola} />
            </g>
          )
        })}
        <circle cx={x} cy={y} r={Math.max(1.2, r * 0.08)} className={styles.wheelHub} />
      </g>
    </Layer>
  )
}

/** La giostra dei cavalli, lontana: il tetto a strisce, i pali e le lucine. */
function Carousel({ x, base, w }: { x: number; base: number; w: number }) {
  const h = w * 0.75
  const roof = base - h
  const stripes = STRIPES
  return (
    <>
      <path
        d={`M ${x - w / 2} ${base} L ${x + w / 2} ${base} L ${x + w / 2 - 1.5} ${base - 3} L ${x - w / 2 + 1.5} ${base - 3} Z`}
        className={styles.carouselBase}
      />
      {[-0.36, -0.12, 0.12, 0.36].map((f) => (
        <g key={f}>
          <line x1={x + f * w} y1={roof + w * 0.2} x2={x + f * w} y2={base - 3} className={styles.pole} />
          <path
            d={`M ${x + f * w - 2.2} ${base - 7 - ((f * 10) % 3)} q 1.2 -2.4 3.4 -1 l 1 -1.4 l 0.6 1.8 q -0.4 2.6 -3.4 1.6 Z`}
            className={styles.horse}
          />
        </g>
      ))}
      {Array.from({ length: stripes }, (_, i) => {
        const x0 = x - w / 2 + (i * w) / stripes
        const x1 = x0 + w / stripes
        return (
          <path
            key={i}
            d={`M ${x} ${roof} L ${x1} ${roof + w * 0.2} L ${x0} ${roof + w * 0.2} Z`}
            className={i % 2 ? styles.roofLight : styles.roof}
          />
        )
      })}
      <path d={`M ${x - w / 2 - 0.6} ${roof + w * 0.2} L ${x + w / 2 + 0.6} ${roof + w * 0.2}`} className={styles.roofEdge} />
      {Array.from({ length: stripes + 1 }, (_, i) => (
        <circle key={i} cx={x - w / 2 + (i * w) / stripes} cy={roof + w * 0.2 + 1} r={0.55} className={styles.bulb} />
      ))}
      <path d={`M ${x} ${roof} L ${x} ${roof - 3}`} className={styles.flagPole} />
      <path d={`M ${x} ${roof - 3} L ${x + 2.6} ${roof - 2.2} L ${x} ${roof - 1.4} Z`} fill="#ffd43b" className={styles.flag} />
    </>
  )
}

type Spark = readonly [x: number, y: number, r: number]
/** Gli aloni delle lampadine, che si accendono a turno: metà da una parte del tempo, metà dall'altra. */
function Glows({ at, glow, late }: { at: Spark[]; glow: string; late: boolean }) {
  const mine = at.filter((_, i) => i % 2 === (late ? 1 : 0))
  const [left, up] = [Math.min(...mine.map(([x, , r]) => x - r)), Math.min(...mine.map(([, y, r]) => y - r))]
  const [right, down] = [Math.max(...mine.map(([x, , r]) => x + r)), Math.max(...mine.map(([, y, r]) => y + r))]
  return (
    <Layer x={left} y={up} w={right - left} h={down - up} className={late ? styles.blinkLate : styles.blink}>
      {mine.map(([x, y, r]) => (
        <circle key={x} cx={x} cy={y} r={r} fill={`url(#${glow})`} />
      ))}
    </Layer>
  )
}
const STRIPES = 6
/** Le lampadine del tendone: quelle appese al filo e quelle sotto le strisce. */
const HANGING = Array.from({ length: 12 }, (_, i): Spark => {
  const x = 4 + i * 8.4
  const t = ((x % 50) - 25) / 25
  return [x, 16.6 - 3.4 * t * t, 2.6]
})
const TUCKED = Array.from({ length: 10 }, (_, i): Spark => [5 + i * 10, 10.6, 2.3])

/** Il tendone a strisce in cima, con il filo delle lampadine che pende sotto. */
function Awning({ top }: { top: number }) {
  return (
    <g transform={`translate(0 ${top})`}>
      <path d="M 0 12.2 Q 25 19 50 12.2 Q 75 19 100 12.2" className={styles.wire} />
      {HANGING.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={0.95} className={styles.bulb} />
      ))}
      <rect x={0} y={-2} width={100} height={10} className={styles.awningBack} />
      {Array.from({ length: 10 }, (_, i) => (
        <path
          key={i}
          d={`M ${i * 10} 1.8 L ${i * 10 + 10} 1.8 L ${i * 10 + 10} 7.4 A 5 3.2 0 0 1 ${i * 10} 7.4 Z`}
          className={i % 2 ? styles.awningLight : styles.awning}
        />
      ))}
      <rect x={-1} y={-2} width={102} height={4.2} className={styles.awningTop} />
      {TUCKED.map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r={0.8} className={styles.bulb} />
      ))}
    </g>
  )
}

/** Il viola del fondo nei giochi a tutto spazio: lo stesso di `.open` nel CSS. */
const DUSK = '#4739af'
/** Su quante unità le giostre si perdono nel fondo. */
const FADE = 18

/** Il cielo della fiera fra il tendone (in cima) e il terreno (dove comincia il gioco). */
type SkyProps = { height: number; horizon: number; reach: number; floor: number; open: boolean; rides: boolean }
const Sky = memo(function Sky({ height, horizon, reach, floor, open, rides }: SkyProps) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const glow = `glow${id}`
  const soft = `url(#soft${id})`
  const top = -height
  // Il cielo libero: sotto il cartello appeso al tendone, fino all'orizzonte.
  const free = top + 28
  const band = Math.max(10, horizon - reach - free)
  const at = (f: number) => free + f * band
  const r = Math.max(11, Math.min(30, (band - 6) / 2.1))
  // La ruota sta sopra lo spazio del gioco; le gambe scendono fino a terra, dietro.
  const wheel = { x: 4 + r * 0.95, y: horizon - reach - 2 - r * 1.05 }
  const carouselW = Math.min(34, Math.max(20, 100 - (wheel.x + r) - 6))
  const carousel = { x: 100 - carouselW / 2 - 3, base: horizon + 1, w: carouselW }
  const lamps = Array.from({ length: STRIPES + 1 }, (_, i): Spark => [
    carousel.x - carouselW / 2 + (i * carouselW) / STRIPES,
    carousel.base - carouselW * 0.55 + 1,
    1.6,
  ])
  return (
    <div className={styles.sky} aria-hidden="true">
      <svg viewBox={`0 ${top} 100 ${height}`} className={styles.back}>
        <defs>
          <linearGradient id={`sky${id}`} x1={0} y1={0} x2={0} y2={1}>
            <stop offset="0%" stopColor="#1a1250" />
            <stop offset="70%" stopColor="#3b2d93" />
            <stop offset="100%" stopColor="#5140b0" />
          </linearGradient>
          {open && (
            <>
              <linearGradient id={`dusk${id}`} gradientUnits="userSpaceOnUse" x1={0} y1={top} x2={0} y2={horizon - FADE * 0.4}>
                <stop offset="0%" stopColor="#2a1f80" />
                <stop offset="55%" stopColor="#392c99" />
                <stop offset="100%" stopColor={DUSK} />
              </linearGradient>
              {/* Sale piano e si chiude piano: con due soli colori si vedrebbe dove comincia. */}
              <linearGradient id={`fade${id}`} gradientUnits="userSpaceOnUse" x1={0} y1={floor - FADE} x2={0} y2={floor}>
                <stop offset="0%" stopColor={DUSK} stopOpacity={0} />
                <stop offset="30%" stopColor={DUSK} stopOpacity={0.16} />
                <stop offset="60%" stopColor={DUSK} stopOpacity={0.6} />
                <stop offset="85%" stopColor={DUSK} stopOpacity={0.94} />
                <stop offset="100%" stopColor={DUSK} />
              </linearGradient>
            </>
          )}
          <radialGradient id={glow}>
            <stop offset="0%" stopColor="#ffe680" stopOpacity={0.7} />
            <stop offset="100%" stopColor="#ffd43b" stopOpacity={0} />
          </radialGradient>
          {/* Lo sfondo un po' sfocato, per non distrarre dal gioco: restano nitidi solo il tendone e il gioco. */}
          <filter id={`soft${id}`} x="-5%" y="-5%" width="110%" height="110%">
            <feGaussianBlur stdDeviation={0.35} />
          </filter>
        </defs>
        <rect x={0} y={top} width={100} height={height} fill={`url(#${open ? 'dusk' : 'sky'}${id})`} />
        <g filter={soft} className={styles.far}>
          <circle cx={86} cy={at(0.16)} r={10} fill={`url(#${glow})`} />
          <circle cx={86} cy={at(0.16)} r={5} className={styles.moon} />
          <circle cx={84.3} cy={at(0.16) - 1.3} r={1} className={styles.crater} />
          <circle cx={87.8} cy={at(0.16) + 1.5} r={0.7} className={styles.crater} />
          {rides && (
            <>
              {[
                { x: 14, w: 24, peak: floor - 14, flag: '#ffd43b' },
                { x: 52, w: 26, peak: floor - 12, flag: '#74ccff' },
                { x: 92, w: 22, peak: floor - 11, flag: '#ff8270' },
              ].map((t) => (
                <g key={t.x}>
                  <path d={`M ${t.x} ${t.peak - 3.5} L ${t.x} ${t.peak}`} className={styles.flagPole} />
                  <path
                    d={`M ${t.x} ${t.peak - 3.5} L ${t.x + 3} ${t.peak - 2.6} L ${t.x} ${t.peak - 1.7} Z`}
                    fill={t.flag}
                    className={styles.flag}
                  />
                  <path
                    d={`M ${t.x - t.w / 2} ${floor + 2} L ${t.x} ${t.peak} L ${t.x + t.w / 2} ${floor + 2} Z`}
                    className={styles.tent}
                  />
                  <path
                    d={`M ${t.x} ${t.peak} L ${t.x - 3} ${floor + 2} M ${t.x} ${t.peak} L ${t.x + 3} ${floor + 2}`}
                    className={styles.tentSeam}
                  />
                </g>
              ))}
              <path
                d={`M ${wheel.x - r * 0.55} ${floor + 2} L ${wheel.x} ${wheel.y} L ${wheel.x + r * 0.55} ${floor + 2}`}
                className={styles.wheelLeg}
              />
              <Carousel {...carousel} />
              {/* Le bandierine fra la ruota e la giostra. */}
              {(() => {
                const x0 = wheel.x + r * 0.5
                const y0 = wheel.y - r * 0.55
                const x1 = 99
                const y1 = horizon - carouselW * 0.75 - 4
                const n = 9
                return (
                  <g>
                    <path d={`M ${x0} ${y0} Q ${(x0 + x1) / 2} ${Math.max(y0, y1) + 6} ${x1} ${y1}`} className={styles.wire} />
                    {Array.from({ length: n }, (_, i) => {
                      const t = (i + 0.5) / n
                      const qx = (1 - t) * (1 - t) * x0 + 2 * t * (1 - t) * ((x0 + x1) / 2) + t * t * x1
                      const qy = (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * (Math.max(y0, y1) + 6) + t * t * y1
                      return (
                        <path
                          key={i}
                          d={`M ${qx - 1.4} ${qy - 0.3} L ${qx + 1.4} ${qy - 0.3} L ${qx} ${qy + 2.6} Z`}
                          fill={BUNTING[i % BUNTING.length]}
                          className={styles.flag}
                        />
                      )
                    })}
                  </g>
                )
              })()}
            </>
          )}
        </g>
      </svg>
      {SPARKS.map(([x, f, s], i) => (
        <Layer key={`${x},${f}`} x={x - 3} y={at(f) - 3} w={6} h={6} className={styles.twinkle} delay={-i * 0.6}>
          <path d={sparkle(x, at(f), s)} className={styles.spark} />
        </Layer>
      ))}
      <Layer x={65} y={at(0.02) - 2} w={9} h={6} className={styles.shooting}>
        <path d={`M 72 ${at(0.02)} l -4.7 1.7`} className={styles.trail} />
      </Layer>
      {rides && (
        <>
          <Wheel {...wheel} r={r} soft={soft} />
          <Glows at={lamps} glow={glow} late />
          <Glows at={lamps} glow={glow} late={false} />
          {[
            { x: 60, y: at(0.42), color: '#ff8270', delay: 0 },
            { x: 70, y: at(0.5), color: '#ffd43b', delay: -1.4 },
            { x: 8, y: at(0.05), color: '#74ccff', delay: -2.6 },
          ].map((b) => (
            <Layer key={b.x} x={b.x - 4.5} y={b.y - 5.5} w={9} h={21} className={styles.balloon} delay={b.delay}>
              <g filter={soft} className={styles.far}>
                <path d={`M ${b.x} ${b.y + 4.2} q -1.2 3 0.4 5.5 t -0.4 5`} className={styles.string} />
                <ellipse cx={b.x} cy={b.y} rx={3.4} ry={4.2} fill={b.color} className={styles.balloonBody} />
                <path
                  d={`M ${b.x - 0.7} ${b.y + 4.1} L ${b.x + 0.7} ${b.y + 4.1} L ${b.x} ${b.y + 5} Z`}
                  fill={b.color}
                  className={styles.balloonBody}
                />
                <ellipse cx={b.x - 1.2} cy={b.y - 1.6} rx={0.8} ry={1.3} className={styles.balloonGloss} />
              </g>
            </Layer>
          ))}
        </>
      )}
      <Layer x={0} y={floor - FADE} w={100} h={FADE - floor}>
        {open && <rect x={0} y={floor - FADE} width={100} height={FADE + 0.5} fill={`url(#fade${id})`} />}
        <rect x={0} y={floor} width={100} height={-floor + 1} className={open ? styles.open : styles.soil} />
      </Layer>
      <Layer x={0} y={top - 2} w={100} h={24}>
        <Awning top={top} />
      </Layer>
      {[false, true].map((late) => (
        <Glows key={`${late}`} at={HANGING.map(([x, y, s]): Spark => [x, y + top, s])} glow={glow} late={late} />
      ))}
      {[false, true].map((late) => (
        <Glows key={`${late}`} at={TUCKED.map(([x, y, s]): Spark => [x, y + top, s])} glow={glow} late={!late} />
      ))}
    </div>
  )
})

/** La fiera di sera a tutto schermo, con il cartello delle istruzioni e il gioco in basso. */
export function NightFair({ children, sign, groundInset = 4, reach = 0, floor, fill = false, rides = true }: Props) {
  const { ref, ground, height, foot, pad, unit } = useUnits()
  const horizon = -(foot - groundInset)
  return (
    <div ref={ref} className={styles.stage} style={{ '--u': `${unit}px` } as CSSProperties}>
      <Sky
        height={height}
        horizon={horizon}
        reach={reach}
        floor={floor === undefined ? horizon : -(pad + floor)}
        open={fill}
        rides={rides}
      />
      <div className={styles.sign} aria-live="polite">
        {sign}
      </div>
      <div ref={ground} className={fill ? `${styles.ground} ${styles.fill}` : styles.ground}>
        {children}
      </div>
    </div>
  )
}
