import { memo, type ReactNode } from 'react'
import { CENTER, LAND_MS, PEDESTAL_TOP, type Landing, type Prize } from '../../../../shared/tower.ts'
import styles from './TowerScene.module.css'

/*
 * La torre come nel quaderno: il banco rosa con le stelline, la rotaia della gru in alto e il piedistallo verde acqua.
 * Ogni premio è un peluche disegnato, un cuscino largo quanto il suo ripiano: il colore dice che animale è.
 */

/** I colori dei premi, uno per tipo (e per animale). */
export const PRIZE_COLORS = ['#ff8270', '#74ccff', '#ffd43b', '#c6ee52', '#ffa6d5', '#ffa63d', '#b9a5ff', '#7fe0c2']

/** Il ripiano del piedistallo. */
export const FLOOR = 136
/** Dove sta il fondo del premio che oscilla, appeso alla gru. */
export const HANG = 34
/** Quanto dura lo scivolone di un premio che manca il ripiano, dopo che è arrivato giù. */
export const SLIP_MS = 650
/** La torre ferma, senza la gru: basta la parte bassa del disegno, dove sta anche la torre più alta. */
export const STILL_VIEW = '0 38 100 112'

const INK = '#1d1445'
const mix = (color: string, other: string, amount: number) => `color-mix(in oklab, ${color}, ${other} ${amount}%)`

/** I toni di un peluche: il fianco in ombra, il tratto del disegno e la parte chiara (muso, orecchie dentro). */
const tonesOf = (color: string) => ({
  fill: color,
  shade: mix(color, INK, 22),
  line: mix(color, INK, 58),
  light: mix(color, '#ffffff', 55),
})
type Tones = ReturnType<typeof tonesOf>

/** Un occhio a chicco con il riflesso. */
const Eye = ({ x, y, r = 1 }: { x: number; y: number; r?: number }) => (
  <>
    <ellipse cx={x} cy={y} rx={0.78 * r} ry={1.05 * r} className={styles.eye} />
    <circle cx={x + 0.28 * r} cy={y - 0.38 * r} r={0.3 * r} className={styles.glint} />
  </>
)

/** w e h sono larghezza e altezza del cuscino; y è l'altezza degli occhi (negativa, dal fondo). */
type Parts = { w: number; h: number; y: number; t: Tones }
const outlined = (t: Tones) => ({ fill: t.fill, stroke: t.line })
const inner = (t: Tones) => ({ fill: t.light })

/** Gli animali, uno per tipo: le orecchie (o quello che spunta in cima) dietro al cuscino, e il muso davanti. */
const ANIMALS: { back: (p: Parts) => ReactNode; face: (p: Parts) => ReactNode }[] = [
  // Volpe: orecchie a punta e muso chiaro.
  {
    back: ({ w, h, t }) =>
      [-1, 1].map((s) => {
        const e = w / 2 - 4
        return (
          <g key={s}>
            <path
              d={`M ${s * (e + 3)} ${-h + 1.5} L ${s * (e + 0.8)} ${-h - 4.4} L ${s * (e - 2.2)} ${-h + 1.5} Z`}
              style={outlined(t)}
              className={styles.line}
            />
            <path d={`M ${s * (e + 1.9)} ${-h + 0.6} L ${s * (e + 0.9)} ${-h - 2.6} L ${s * (e - 0.8)} ${-h + 0.6} Z`} style={inner(t)} />
          </g>
        )
      }),
    face: ({ y, t }) => (
      <>
        <path
          d={`M -4.6 ${y + 0.4} Q -2.2 ${y + 4.2} 0 ${y + 2.6} Q 2.2 ${y + 4.2} 4.6 ${y + 0.4} Q 2.4 ${y + 1.6} 0 ${y + 1.2} Q -2.4 ${y + 1.6} -4.6 ${y + 0.4} Z`}
          style={inner(t)}
        />
        <Eye x={-2.3} y={y} />
        <Eye x={2.3} y={y} />
        <path d={`M -0.7 ${y + 1.3} L 0.7 ${y + 1.3} L 0 ${y + 2} Z`} className={styles.nose} />
        <path d={`M -1 ${y + 2.4} Q 0 ${y + 3.1} 1 ${y + 2.4}`} className={styles.mouth} />
      </>
    ),
  },
  // Orsetto: orecchie tonde e muso chiaro con il nasone.
  {
    back: ({ w, h, t }) =>
      [-1, 1].map((s) => (
        <g key={s}>
          <circle cx={s * (w / 2 - 3.4)} cy={-h + 0.4} r={2.5} style={outlined(t)} className={styles.line} />
          <circle cx={s * (w / 2 - 3.4)} cy={-h + 0.2} r={1.3} style={inner(t)} />
        </g>
      )),
    face: ({ y, t }) => (
      <>
        <Eye x={-2.5} y={y - 0.3} />
        <Eye x={2.5} y={y - 0.3} />
        <ellipse cx={0} cy={y + 1.9} rx={2.4} ry={1.7} style={inner(t)} />
        <ellipse cx={0} cy={y + 1.3} rx={0.9} ry={0.6} className={styles.nose} />
        <path
          d={`M 0 ${y + 1.9} L 0 ${y + 2.4} M -0.9 ${y + 2.6} Q 0 ${y + 3.1} 0 ${y + 2.4} Q 0 ${y + 3.1} 0.9 ${y + 2.6}`}
          className={styles.mouth}
        />
      </>
    ),
  },
  // Pulcino: il ciuffo, il becco e le alette.
  {
    back: ({ h, t }) => (
      <path
        d={`M -0.4 ${-h + 0.8} Q -2.4 ${-h - 2.8} -0.6 ${-h - 4} M 0.2 ${-h + 0.8} Q 0.4 ${-h - 3} 1.9 ${-h - 3.8} M 0.6 ${-h + 0.8} Q 2.4 ${-h - 1.6} 3.3 ${-h - 1.6}`}
        style={{ fill: 'none', stroke: t.line }}
        className={styles.tuft}
      />
    ),
    face: ({ y, w, t }) => (
      <>
        <Eye x={-2.4} y={y} />
        <Eye x={2.4} y={y} />
        <path d={`M -1.3 ${y + 1.4} L 1.3 ${y + 1.4} L 0 ${y + 3} Z`} className={styles.beak} />
        <path d={`M -1.3 ${y + 1.4} L 1.3 ${y + 1.4}`} className={styles.beakLine} />
        {[-1, 1].map((s) => (
          <path
            key={s}
            d={`M ${s * (w / 2 - 1.2)} ${y + 0.2} Q ${s * (w / 2 - 3.6)} ${y + 2} ${s * (w / 2 - 1.2)} ${y + 3.6}`}
            style={{ stroke: t.line }}
            className={styles.mouth}
          />
        ))}
      </>
    ),
  },
  // Rana: le gobbe degli occhi in cima, gli occhioni e il sorriso largo.
  {
    back: ({ h, t }) =>
      [-1, 1].map((s) => <circle key={s} cx={s * 3.2} cy={-h + 0.6} r={2.6} style={outlined(t)} className={styles.line} />),
    face: ({ y }) => (
      <>
        {[-1, 1].map((s) => (
          <g key={s}>
            <circle cx={s * 3.2} cy={y - 0.6} r={1.9} className={styles.white} />
            <Eye x={s * 3.2 + 0.2} y={y - 0.4} r={0.85} />
          </g>
        ))}
        <path d={`M -3.6 ${y + 1.8} Q 0 ${y + 4.4} 3.6 ${y + 1.8}`} className={styles.mouth} />
        <circle cx={-0.6} cy={y + 1} r={0.22} className={styles.eye} />
        <circle cx={0.6} cy={y + 1} r={0.22} className={styles.eye} />
      </>
    ),
  },
  // Maialino: orecchie piegate e grugno.
  {
    back: ({ w, h, t }) =>
      [-1, 1].map((s) => {
        const e = w / 2 - 3.6
        return (
          <path
            key={s}
            d={`M ${s * (e + 2.4)} ${-h + 1.4} L ${s * (e + 2.6)} ${-h - 3} Q ${s * (e + 0.4)} ${-h - 2.6} ${s * (e - 1.6)} ${-h + 1.4} Z`}
            style={outlined(t)}
            className={styles.line}
          />
        )
      }),
    face: ({ y, t }) => (
      <>
        <Eye x={-2.7} y={y - 0.4} />
        <Eye x={2.7} y={y - 0.4} />
        <ellipse cx={0} cy={y + 1.5} rx={2.2} ry={1.5} style={{ fill: t.light, stroke: t.line }} className={styles.line} />
        <ellipse cx={-0.7} cy={y + 1.5} rx={0.32} ry={0.55} style={{ fill: t.line }} />
        <ellipse cx={0.7} cy={y + 1.5} rx={0.32} ry={0.55} style={{ fill: t.line }} />
      </>
    ),
  },
  // Gatto: orecchie a punta rosa dentro, le strisce in fronte e i baffi.
  {
    back: ({ w, h, t }) =>
      [-1, 1].map((s) => {
        const e = w / 2 - 3.2
        return (
          <g key={s}>
            <path
              d={`M ${s * (e + 2.4)} ${-h + 1.4} L ${s * (e + 1.2)} ${-h - 3.8} L ${s * (e - 2)} ${-h + 1.4} Z`}
              style={outlined(t)}
              className={styles.line}
            />
            <path
              d={`M ${s * (e + 1.5)} ${-h + 0.6} L ${s * (e + 1.1)} ${-h - 2} L ${s * (e - 0.6)} ${-h + 0.6} Z`}
              className={styles.pinkInner}
            />
          </g>
        )
      }),
    face: ({ y, h, t }) => (
      <>
        {[-1.2, 0, 1.2].map((x) => (
          <path key={x} d={`M ${x} ${-h + 2.4} l 0 1.4`} style={{ stroke: t.line }} className={styles.stripe} />
        ))}
        <Eye x={-2.4} y={y} />
        <Eye x={2.4} y={y} />
        <path d={`M -0.55 ${y + 1.2} L 0.55 ${y + 1.2} L 0 ${y + 1.8} Z`} className={styles.pinkNose} />
        <path d={`M -1.3 ${y + 2} q 0.65 0.8 1.3 0 q 0.65 0.8 1.3 0`} className={styles.mouth} />
        {[-1, 1].map((s) => (
          <path
            key={s}
            d={`M ${s * 2.4} ${y + 1.9} l ${s * 2.6} -0.5 M ${s * 2.4} ${y + 2.4} l ${s * 2.6} 0.4`}
            className={styles.whisker}
          />
        ))}
      </>
    ),
  },
  // Coniglio: orecchie lunghe e dentoni.
  {
    back: ({ h, t }) =>
      [-1, 1].map((s) => (
        <g key={s} transform={`rotate(${s * 12} ${s * 2.4} ${-h})`}>
          <ellipse cx={s * 2.4} cy={-h - 3} rx={1.6} ry={4.4} style={outlined(t)} className={styles.line} />
          <ellipse cx={s * 2.4} cy={-h - 2.6} rx={0.7} ry={3} className={styles.pinkInner} />
        </g>
      )),
    face: ({ y }) => (
      <>
        <Eye x={-2.4} y={y} />
        <Eye x={2.4} y={y} />
        <ellipse cx={0} cy={y + 1.2} rx={0.65} ry={0.45} className={styles.pinkNose} />
        <path d={`M 0 ${y + 1.6} L 0 ${y + 2.1} M -1.1 ${y + 1.9} Q 0 ${y + 2.6} 1.1 ${y + 1.9}`} className={styles.mouth} />
        <rect x={-0.65} y={y + 2.2} width={1.3} height={1.1} rx={0.25} className={styles.teeth} />
      </>
    ),
  },
  // Mostriciattolo: cornetti, un occhio solo e il dentino.
  {
    back: ({ w, h }) =>
      [-1, 1].map((s) => (
        <path
          key={s}
          d={`M ${s * (w / 2 - 5.4)} ${-h + 1.4} Q ${s * (w / 2 - 4)} ${-h - 3.2} ${s * (w / 2 - 2)} ${-h - 4} Q ${s * (w / 2 - 2.6)} ${-h - 1} ${s * (w / 2 - 2.4)} ${-h + 1.4} Z`}
          className={styles.horn}
        />
      )),
    face: ({ y }) => (
      <>
        <circle cx={0} cy={y - 0.4} r={2.2} className={styles.white} />
        <Eye x={0.3} y={y - 0.2} r={1.15} />
        <path d={`M -2.6 ${y + 2} Q 0 ${y + 4} 2.6 ${y + 2} Z`} className={styles.grin} />
        <path d={`M 0.6 ${y + 2.5} L 1.1 ${y + 3.4} L 1.6 ${y + 2.4} Z`} className={styles.fang} />
      </>
    ),
  },
]

/**
 * Un premio di peluche, come nel quaderno: un cuscino piatto largo quanto il suo ripiano, col fianco più scuro,
 * la cucitura tratteggiata in cima (il ripiano dove si appoggia il premio dopo), le zampette e il punto giallo sotto.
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
  const { top: w, height: h } = prize
  const t = tonesOf(PRIZE_COLORS[prize.kind % PRIZE_COLORS.length]!)
  const animal = ANIMALS[prize.kind % ANIMALS.length]!
  const r = Math.min(3.4, h * 0.32)
  // Gli occhi nella fascia libera fra la cucitura in cima (dove poggia il punto del premio di sopra) e il proprio punto sotto.
  const parts = { w, h, t, y: -h * 0.56 }
  return (
    <g transform={`translate(${x} ${bottom}) rotate(${tilt})`}>
      {animal.back(parts)}
      <rect x={-w / 2} y={-h} width={w} height={h} rx={r} style={{ fill: t.shade }} />
      <rect x={-w / 2} y={-h} width={w} height={h - 1.7} rx={r} style={{ fill: t.fill }} />
      <rect x={-w / 2} y={-h} width={w} height={h} rx={r} style={{ fill: 'none', stroke: t.line }} className={styles.line} />
      <line x1={-w / 2 + 2} x2={w / 2 - 2} y1={-h + 1.5} y2={-h + 1.5} className={styles.stitch} />
      <path d={`M ${-w / 2 + 1.6} ${-h + 3.6} Q ${-w / 2 + 1.7} ${-h + 2} ${-w / 2 + 3.4} ${-h + 1.9}`} className={styles.gloss} />
      {[-1, 1].map((s) => (
        <ellipse
          key={s}
          cx={s * (w / 2 - 3.6)}
          cy={-0.5}
          rx={2.3}
          ry={1.1}
          style={{ fill: t.shade, stroke: t.line }}
          className={styles.line}
        />
      ))}
      <ellipse cx={-4.6} cy={parts.y + 1.4} rx={1.2} ry={0.7} className={styles.cheek} />
      <ellipse cx={4.6} cy={parts.y + 1.4} rx={1.2} ry={0.7} className={styles.cheek} />
      {animal.face(parts)}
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

/** Il piedistallo verde acqua; nell'ultima torre è un carrello con le ruote su un binario. */
/** Il ripiano con la luce sul bordo, e sotto la stella e le lampadine. */
const PedestalArt = ({ x, l, low = false }: { x: number; l: number; low?: boolean }) => (
  <>
    <path d={star(x, FLOOR + (low ? 7.2 : 9), low ? 1.2 : 1.9)} className={styles.bulb} />
    {[-9, -5.4, 5.4, 9].map((far) => (
      <circle key={far} cx={x + far} cy={FLOOR + (low ? 7.2 : 9)} r={0.8} className={styles.bulb} />
    ))}
    <rect x={l} y={FLOOR} width={PEDESTAL_TOP} height={4.5} rx={2.2} className={styles.pedestal} />
    <path d={`M${l + 3} ${FLOOR + 1.3}h${PEDESTAL_TOP - 12}`} className={styles.gloss} />
  </>
)

/** Il banco, che resta fermo: la parete a strisce, le mensole dei premi, la rotaia della gru e il pavimento. */
const Booth = memo(function Booth() {
  return (
    <>
      <rect width={100} height={150} className={styles.back} />
      {Array.from({ length: 6 }, (_, i) => (
        <rect key={i} x={i * 18 - 4} width={9} height={150} className={styles.stripe} />
      ))}
      {STARS.map(([cx, cy, r]) => (
        <path key={`${cx},${cy}`} d={star(cx, cy, r)} className={styles.star} />
      ))}
      {/* Le mensole ai lati, con i premi in penombra: la torre cresce in mezzo. */}
      {[0, 1].map((side) => (
        <g key={side} transform={side ? 'translate(100 0) scale(-1 1)' : undefined}>
          {[70, 100, 128].map((y, i) => (
            <g key={y}>
              <path d={`M4 ${y - 4.6}a2.4 2.4 0 1 1 3-3.4h2a2.4 2.4 0 1 1 3 3.4q1.6 2 0 4.6H4q-1.6-2.6 0-4.6z`} className={styles.toy} />
              {i === 1 && <path d={star(13.4, y - 3.4, 1.7)} className={styles.toy} />}
              <rect x={-1} y={y} width={18} height={2.2} rx={1.1} className={styles.shelf} />
              <path d={`M12 ${y + 2.2}q0 4-5 5.4v-5.4z`} className={styles.bracket} />
            </g>
          ))}
        </g>
      ))}
      <rect y={141} width={100} height={9} className={styles.floor} />
      <path d="M0 141H100M17 141l-3 9M34 141l-1.6 9M50 141v9M66 141l1.6 9M83 141l3 9" className={styles.board} />
      <rect x={-1} y={1.4} width={102} height={4.2} className={styles.rail} />
      <path d={`M0 5${'l3-3 3 3'.repeat(17)}`} className={styles.truss} />
    </>
  )
})

function Pedestal({ x, sliding }: { x: number; sliding: boolean }) {
  const l = x - PEDESTAL_TOP / 2
  if (!sliding) {
    return (
      <>
        <ellipse cx={x} cy={149} rx={PEDESTAL_TOP / 2 + 5} ry={2.2} className={styles.shadow} />
        <rect x={l} y={FLOOR} width={PEDESTAL_TOP} height={16} rx={2.4} className={styles.pedestalSide} />
        <PedestalArt x={x} l={l} />
      </>
    )
  }
  return (
    <>
      <rect x={CENTER - 36} y={147.6} width={72} height={1.8} rx={0.9} className={styles.track} />
      <rect x={l} y={FLOOR} width={PEDESTAL_TOP} height={10} rx={2.4} className={styles.pedestalSide} />
      <PedestalArt x={x} l={l} low />
      {[-1, 1].map((s) => (
        <g key={s}>
          <circle cx={x + s * 9} cy={146} r={2.4} className={styles.wheel} />
          <circle cx={x + s * 9} cy={146} r={0.8} className={styles.hub} />
        </g>
      ))}
    </>
  )
}

type Props = {
  prizes: Prize[]
  /** I premi già sulla torre (ok) e quello caduto, se c'è: x è contato dal centro del piedistallo. */
  landings: Landing[]
  /** Di quanto è scostato il piedistallo dal centro, adesso. */
  slide?: number
  /** Il piedistallo corre su un binario (ultima torre). */
  sliding?: boolean
  /** Il premio che oscilla appeso alla gru. */
  swinging?: { prize: Prize; x: number } | null
  /** Il premio appena lasciato: dove è stato lasciato (x sulla pagina) e da quanto. */
  falling?: { index: number; x: number; ms: number } | null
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
  slide = 0,
  sliding = false,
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
  const base = CENTER + slide
  const sideOf = (i: number) => Math.sign(landings[i]!.x - (i === 0 ? 0 : landings[i - 1]!.x)) || 1
  const clawY = swinging ? hang - swinging.prize.height - 2 : 0
  return (
    <svg viewBox={viewBox} className={`${styles.scene} ${className ?? ''}`} role="img" aria-label={label}>
      <Booth />
      <Pedestal x={base} sliding={sliding} />
      {landings.map((landing, i) => {
        const prize = prizes[i]!
        const missed = !landing.ok
        if (falling?.index === i) {
          // Cade dritto fino al ripiano; se lì sotto c'è il vuoto, scivola giù dal bordo girandosi.
          const p = Math.min(1, falling.ms / LAND_MS)
          if (falling.ms < LAND_MS) return <PrizeShape key={i} prize={prize} x={falling.x} bottom={hang + (bottoms[i]! - hang) * p * p} />
          if (!missed) return <PrizeShape key={i} prize={prize} x={base + landing.x} bottom={bottoms[i]!} />
          const after = Math.min(1, (falling.ms - LAND_MS) / SLIP_MS)
          return (
            <PrizeShape
              key={i}
              prize={prize}
              x={falling.x + sideOf(i) * 14 * after}
              bottom={bottoms[i]! + 160 * after * after}
              tilt={sideOf(i) * 120 * after}
              missed
            />
          )
        }
        if (missed) {
          if (!frozenMiss) return null
          return <PrizeShape key={i} prize={prize} x={base + landing.x} bottom={bottoms[i]!} tilt={sideOf(i) * 22} missed />
        }
        return <PrizeShape key={i} prize={prize} x={base + landing.x} bottom={bottoms[i]!} />
      })}
      {missIndex >= 0 && frozenMiss && (
        <circle cx={base + landings[missIndex]!.x} cy={bottoms[missIndex]!} r={3.4} className={styles.missRing} />
      )}
      {swinging && (
        <g>
          <rect x={swinging.x - 6} y={1.8} width={12} height={5.4} rx={1.6} className={styles.trolley} />
          <circle cx={swinging.x - 3.2} cy={2.4} r={1.3} className={styles.cog} />
          <circle cx={swinging.x + 3.2} cy={2.4} r={1.3} className={styles.cog} />
          <line x1={swinging.x} x2={swinging.x} y1={7.2} y2={clawY} className={styles.rope} />
          <path
            d={`M ${swinging.x - 4} ${clawY} L ${swinging.x + 4} ${clawY} L ${swinging.x + 2.5} ${clawY + 3} M ${swinging.x - 4} ${clawY} L ${swinging.x - 2.5} ${clawY + 3}`}
            className={styles.claw}
          />
          <PrizeShape prize={swinging.prize} x={swinging.x} bottom={hang} />
        </g>
      )}
    </svg>
  )
}
