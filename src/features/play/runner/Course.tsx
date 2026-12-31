import { memo, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { SIZES, type Hit, type Ledge, type Pit, type Runner, type RunnerData, type Thing } from '../../../../shared/runner.ts'
import { faceOf, silhouetteOf } from '../../../components/Avatar.tsx'
import css from './Course.module.css'

/*
 * La corsa vista di lato, al tramonto. Le misure sono in metri: nel disegno y va in giù, quindi l'altezza ha il segno
 * cambiato. Il cielo, il sole, le nuvole, le colline e gli alberi scorrono ognuno più piano: più è lontano, più è lento.
 */

const INK = '#1d1445'
/** Quanto è alto il disegno per ogni metro di larghezza, finché non si è misurato lo spazio che ha. */
const TALL = 2
/** Il fondo delle buche, dove stanno le spine. */
const PIT_FLOOR = -1.25

/** Un numero fra 0 e 1 sempre uguale per lo stesso posto. */
const chance = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}
const f2 = (n: number) => n.toFixed(2)

// ---------------------------------------------------------------- Lo sfondo che scorre

type Layer = { pace: number; color: string; base: number; waves: [height: number, length: number, shift: number][] }
const HILLS: Layer[] = [
  {
    pace: 0.08,
    color: '#f3a08f',
    base: 4.2,
    waves: [
      [1.4, 9, 0],
      [0.7, 3.7, 2],
    ],
  },
  {
    pace: 0.2,
    color: '#d9758c',
    base: 2.6,
    waves: [
      [1, 6, 1],
      [0.5, 2.9, 4],
    ],
  },
  {
    pace: 0.38,
    color: '#a9588f',
    base: 1.2,
    waves: [
      [0.6, 4.4, 3],
      [0.3, 1.9, 0],
    ],
  },
]
const heightOf = ({ base, waves }: Layer, u: number) => waves.reduce((h, [a, l, s]) => h + a * Math.sin(u / l + s), base)

/** Una collina: la sua forma si ripete sempre uguale, ma scorre più piano del prato. */
function Hill({ layer, left, span }: { layer: Layer; left: number; span: number }) {
  const shift = left * layer.pace
  const steps = Math.ceil(span / 0.4) + 1
  const top = Array.from({ length: steps + 1 }, (_, i) => {
    const s = (i * span) / steps
    return `${f2(left + s)},${f2(-heightOf(layer, s + shift))}`
  })
  return <polygon points={`${f2(left)},0.5 ${top.join(' ')} ${f2(left + span)},0.5`} fill={layer.color} />
}

/** Gli alberi davanti alle colline, scuri contro il tramonto. */
function Trees({ left, span }: { left: number; span: number }) {
  const PACE = 0.6
  const EVERY = 2.6
  const shift = left * PACE
  const first = Math.floor(shift / EVERY) - 1
  const trees: ReactNode[] = []
  for (let i = first; i < first + span / EVERY + 3; i++) {
    if (chance(i) < 0.3) continue
    const x = left + i * EVERY + chance(i + 0.5) * 1.4 - shift
    const h = 1.2 + chance(i + 0.7) * 1.1
    const r = 0.45 + chance(i + 0.9) * 0.3
    trees.push(
      chance(i + 0.3) < 0.5 ? (
        <g key={i}>
          <rect x={f2(x - 0.07)} y={f2(-h)} width="0.14" height={f2(h)} />
          <circle cx={f2(x)} cy={f2(-h)} r={f2(r)} />
        </g>
      ) : (
        <polygon key={i} points={`${f2(x - r)},0 ${f2(x)},${f2(-h - r * 1.6)} ${f2(x + r)},0`} />
      ),
    )
  }
  return <g fill="#7a3f86">{trees}</g>
}

function Clouds({ left, span }: { left: number; span: number }) {
  const PACE = 0.04
  const EVERY = 7
  const shift = left * PACE
  const first = Math.floor(shift / EVERY) - 1
  const clouds: ReactNode[] = []
  for (let i = first; i < first + span / EVERY + 3; i++) {
    const x = left + i * EVERY + chance(i + 0.2) * 3 - shift
    const y = -8.5 - chance(i + 0.4) * 4
    const w = 1.6 + chance(i + 0.6) * 1.6
    clouds.push(
      <g key={i}>
        <ellipse cx={f2(x)} cy={f2(y)} rx={f2(w)} ry="0.42" />
        <ellipse cx={f2(x - w * 0.25)} cy={f2(y - 0.3)} rx={f2(w * 0.45)} ry="0.45" />
        <ellipse cx={f2(x + w * 0.25)} cy={f2(y - 0.22)} rx={f2(w * 0.35)} ry="0.38" />
      </g>,
    )
  }
  return <g fill="#ffd9c4">{clouds}</g>
}

// ---------------------------------------------------------------- Il prato, le buche e le assi

/** I pezzi di prato visibili fra left e right: tutto quello che non è buca. */
function grassBetween(pits: Pit[], left: number, right: number) {
  const parts: [number, number][] = []
  let from = left
  for (const [a, b] of pits) {
    if (b < left || a > right) continue
    if (a > from) parts.push([from, a])
    from = Math.max(from, b)
  }
  if (from < right) parts.push([from, right])
  return parts
}

/** Le spine sul fondo di una buca, una ogni 42 centimetri circa. */
function spikesOf(a: number, b: number) {
  const n = Math.max(2, Math.round((b - a) / 0.42)) * 2 + 1
  return Array.from({ length: n }, (_, i) => {
    const x = a + ((b - a) * i) / (n - 1)
    return `${f2(x)},${f2(i % 2 ? -PIT_FLOOR - 0.5 : -PIT_FLOOR)}`
  }).join(' ')
}

/** Quello che sta dentro a un pezzo di terra: i ciuffi sull'orlo e, sotto, i sassi. Sempre gli stessi nello stesso posto. */
function Soil({ from, to, soil }: { from: number; to: number; soil: number }) {
  let blades = ''
  let stones = ''
  for (let i = Math.floor(from / 0.5); i <= to / 0.5; i++) {
    const x = i * 0.5 + chance(i) * 0.3
    if (x < from + 0.1 || x > to - 0.3) continue
    blades += `M${f2(x)} 0.27l0.09 ${f2(0.1 + chance(i + 0.3) * 0.14)}l0.09 ${f2(-0.1 - chance(i + 0.3) * 0.14)}z`
    if (chance(i + 0.6) < 0.55) continue
    const [y, r] = [0.75 + chance(i + 0.8) * Math.max(0, soil - 1), 0.07 + chance(i + 0.2) * 0.08]
    stones += `M${f2(x)} ${f2(y)}a${f2(r * 1.4)} ${f2(r)} 0 1 0 ${f2(r * 2.8)} 0a${f2(r * 1.4)} ${f2(r)} 0 1 0 ${f2(-r * 2.8)} 0z`
  }
  return (
    <>
      <path d={stones} fill="#d7a878" />
      <path d={blades} fill="#8fd06a" />
    </>
  )
}

function Ground({ pits, left, right, soil }: { pits: Pit[]; left: number; right: number; soil: number }) {
  const parts = grassBetween(pits, left, right)
  const holes = pits.filter(([a, b]) => b > left && a < right)
  return (
    <g>
      {holes.map(([a, b]) => (
        <g key={a}>
          <rect x={f2(a)} y="0" width={f2(b - a)} height={f2(soil)} fill="#4a2b4f" />
          <polygon points={spikesOf(a, b)} className={css.spikes} />
          <rect x={f2(a)} y={f2(-PIT_FLOOR)} width={f2(b - a)} height={f2(soil)} fill="#9e6c41" className={css.edge} />
        </g>
      ))}
      {parts.map(([a, b]) => (
        <g key={a}>
          <rect x={f2(a)} y="0" width={f2(b - a)} height={f2(soil + 1)} fill="#b5804f" />
          <rect x={f2(a)} y="0.9" width={f2(b - a)} height="0.35" fill="#9e6c41" />
          <rect x={f2(a)} y="2.1" width={f2(b - a)} height="0.25" fill="#9e6c41" />
          <rect x={f2(a)} y="-0.02" width={f2(b - a)} height="0.3" fill="#8fd06a" />
          <rect x={f2(a)} y="-0.02" width={f2(b - a)} height="0.1" fill="#b4e890" />
          <Soil from={a} to={b} soil={soil} />
          <path d={`M${f2(a)} ${f2(soil + 1)}V0H${f2(b)}V${f2(soil + 1)}`} className={css.edge} />
        </g>
      ))}
    </g>
  )
}

function Plank({ ledge }: { ledge: Ledge }) {
  const { from, to, y } = ledge
  if (ledge.kind === 'cassa')
    return (
      <g>
        <rect x={f2(from)} y={f2(-y)} width={f2(to - from)} height={f2(y)} rx="0.06" fill="#e0a35f" className={css.edge} />
        <path
          d={`M${f2(from + 0.12)} ${f2(-y + 0.12)}L${f2(to - 0.12)} -0.12M${f2(from + 0.12)} -0.12L${f2(to - 0.12)} ${f2(-y + 0.12)}`}
          stroke="#a8693a"
          strokeWidth="0.1"
        />
        <rect x={f2(from)} y={f2(-y)} width={f2(to - from)} height={f2(y)} rx="0.06" fill="none" className={css.edge} />
      </g>
    )
  return (
    <g>
      <rect x={f2(from)} y={f2(-y)} width={f2(to - from)} height="0.34" rx="0.08" fill="#c98b52" className={css.edge} />
      <rect x={f2(from + 0.06)} y={f2(-y + 0.02)} width={f2(to - from - 0.12)} height="0.08" rx="0.04" fill="#8fd06a" />
      {[from + 0.25, to - 0.25].map((x) => (
        <circle key={x} cx={f2(x)} cy={f2(-y + 0.22)} r="0.04" fill={INK} />
      ))}
    </g>
  )
}

// ---------------------------------------------------------------- Gli animali e le staccionate

/** Ogni cosa è disegnata con la base in (0, 0) e l'altezza verso l'alto (y negative). */
const HEDGEHOG = (() => {
  const [w, h] = SIZES.riccio
  const spikes = Array.from({ length: 17 }, (_, k) => {
    const t = Math.PI - (k * Math.PI) / 16
    const r = k % 2 ? 1 : 0.8
    return `${f2((Math.cos(t) * w * r) / 2)},${f2(-Math.sin(t) * h * r)}`
  })
  return (
    <>
      <polygon points={spikes.join(' ')} fill="#6b4428" className={css.edge} />
      <ellipse cx="-0.27" cy="-0.15" rx="0.2" ry="0.14" fill="#e8c39a" className={css.edge} />
      <circle cx="-0.47" cy="-0.17" r="0.05" fill={INK} />
      <circle cx="-0.27" cy="-0.25" r="0.04" fill={INK} />
    </>
  )
})()

const FENCE = (
  <>
    {[-0.17, 0.17].map((x) => (
      <path key={x} d={`M${x - 0.07} 0V-0.95L${x} -1.05L${x + 0.07} -0.95V0Z`} fill="#fbf1dc" className={css.edge} />
    ))}
    {[-0.75, -0.35].map((y) => (
      <rect key={y} x="-0.26" y={y} width="0.52" height="0.13" fill="#fbf1dc" className={css.edge} />
    ))}
  </>
)

const COW = (
  <>
    {[-0.62, -0.38, 0.36, 0.6].map((x) => (
      <rect key={x} x={x - 0.06} y="-0.55" width="0.12" height="0.55" fill="#fbf7ef" className={css.edge} />
    ))}
    <path d="M0.78 -0.95q0.25 0.15 0.12 0.45" fill="none" stroke={INK} strokeWidth="0.06" strokeLinecap="round" />
    <rect x="-0.78" y="-1.16" width="1.58" height="0.68" rx="0.26" fill="#fbf7ef" className={css.edge} />
    <ellipse cx="0.25" cy="-0.92" rx="0.24" ry="0.16" fill={INK} />
    <ellipse cx="-0.35" cy="-0.72" rx="0.16" ry="0.12" fill={INK} />
    <path d="M-0.72 -1.2l-0.12 -0.12M-0.5 -1.2l0.06 -0.12" stroke={INK} strokeWidth="0.06" strokeLinecap="round" />
    <rect x="-0.95" y="-1.24" width="0.5" height="0.5" rx="0.16" fill="#fbf7ef" className={css.edge} />
    <rect x="-0.97" y="-0.96" width="0.42" height="0.22" rx="0.1" fill="#ffb3c1" className={css.edge} />
    <circle cx="-0.62" cy="-1.08" r="0.045" fill={INK} />
  </>
)

/** Un uccello che vola verso chi corre, battendo le ali. */
function Bird({ flap }: { flap: number }) {
  const wing = Math.sin(flap) * 0.32
  return (
    <>
      <path d={`M-0.05 -0.32L0.28 ${f2(-0.32 - wing)}L0.22 -0.24Z`} fill="#4fb3e8" className={css.edge} />
      <ellipse cx="0" cy="-0.27" rx="0.38" ry="0.2" fill="#7fd1f5" className={css.edge} />
      <path d="M-0.37 -0.31L-0.5 -0.26L-0.37 -0.21Z" fill="#ffd43b" className={css.edge} />
      <circle cx="-0.22" cy="-0.32" r="0.045" fill={INK} />
      <path d={`M0.05 -0.3L0.3 ${f2(-0.3 + wing)}L0.2 -0.2Z`} fill="#4fb3e8" className={css.edge} />
    </>
  )
}

function ThingAt({ thing, time }: { thing: Thing; time: number }) {
  const art =
    thing.kind === 'riccio' ? (
      HEDGEHOG
    ) : thing.kind === 'staccionata' ? (
      FENCE
    ) : thing.kind === 'mucca' ? (
      COW
    ) : (
      <Bird flap={time / 70 + thing.x} />
    )
  return <g transform={`translate(${f2(thing.x)} ${f2(-thing.y)})`}>{art}</g>
}

/** I cartelli coi metri, ogni 50. */
function Signs({ left, right }: { left: number; right: number }) {
  const signs: ReactNode[] = []
  for (let m = Math.max(50, Math.ceil(left / 50) * 50); m <= right + 1; m += 50)
    signs.push(
      <g key={m} transform={`translate(${m} 0)`}>
        <rect x="-0.05" y="-1.1" width="0.1" height="1.1" fill="#8a5a33" />
        <rect x="-0.55" y="-1.55" width="1.1" height="0.55" rx="0.1" fill="#ffd43b" className={css.edge} />
        <text x="0" y="-1.15" className={css.signText}>
          {m}
        </text>
      </g>,
    )
  return <g>{signs}</g>
}

// ---------------------------------------------------------------- Chi corre

export type Racer = {
  runner: Runner
  color: string
  shape: AvatarShape
  /** Da quanti ms ha sbattuto; null se corre ancora. */
  crashed: number | null
  hit?: Hit | null
}

const BODY_SIZE = 0.86
function Racer({ runner: { x, y, on }, color, shape, crashed, hit }: Racer) {
  const stride = on === null ? 0.6 : Math.sin(x * 2.4)
  const down = crashed !== null
  const tilt = down ? (hit === 'spine' ? 0 : -18) : on === null ? -8 : 0
  const legs =
    on === null
      ? `M-0.15 -0.14L-0.26 0M0.15 -0.14L0.04 -0.02`
      : `M-0.15 -0.14L${f2(-0.15 + stride * 0.12)} 0M0.15 -0.14L${f2(0.15 - stride * 0.12)} 0`
  return (
    <g transform={`translate(${f2(x)} ${f2(-y)}) rotate(${tilt} 0 -0.5)`}>
      <path d={legs} stroke={INK} strokeWidth="0.09" strokeLinecap="round" fill="none" />
      <g transform={`translate(${-BODY_SIZE / 2} ${-BODY_SIZE - 0.1}) scale(${BODY_SIZE / 100})`}>
        <g fill={INK} stroke={INK} strokeWidth="12" strokeLinejoin="round">
          {silhouetteOf(shape)}
        </g>
        <g fill={color}>{silhouetteOf(shape)}</g>
        {faceOf(shape)}
      </g>
      {down && (
        <g className={css.stars} stroke={INK} strokeWidth="0.07" strokeLinecap="round">
          <path d="M0.55 -1.15l0.25 -0.2M0.62 -0.8l0.32 -0.02M-0.5 -1.15l-0.22 -0.2" />
        </g>
      )}
    </g>
  )
}

// ---------------------------------------------------------------- La scena intera

type Props = {
  data: RunnerData
  racer: Racer
  /** Quanti metri si vedono in larghezza, e quanti ne restano dietro a chi corre. */
  span?: number
  behind?: number
  /** Quanta parte dell'altezza è terra, sotto il prato. */
  soil?: number
  /** Il tempo, per far battere le ali agli uccelli. */
  time?: number
  label: string
}

/** Lo sfondo cambia solo quando ci si sposta: lo stesso disegno per lo stesso punto. */
const Backdrop = memo(function Backdrop({ left, span, top, sky }: { left: number; span: number; top: number; sky: string }) {
  return (
    <>
      <rect x={f2(left)} y={f2(top)} width={f2(span)} height={f2(-top + 1)} fill={`url(#${sky})`} />
      <circle cx={f2(left + span * 0.68)} cy="-4.2" r="1.7" fill="#ffe27a" />
      <Clouds left={left} span={span} />
      {HILLS.map((layer) => (
        <Hill key={layer.pace} layer={layer} left={left} span={span} />
      ))}
      <Trees left={left} span={span} />
    </>
  )
})

export function Course({ data, racer, span = 10, behind = 2, soil = 0.3, time = 0, label }: Props) {
  // Si misura lo spazio: così il prato sta sempre alla stessa altezza dello schermo, e la larghezza non cambia mai.
  const ref = useRef<SVGSVGElement>(null)
  const [aspect, setAspect] = useState(TALL)
  useLayoutEffect(() => {
    const svg = ref.current
    if (!svg || typeof ResizeObserver === 'undefined') return
    const watch = new ResizeObserver(([entry]) => {
      const { width, height } = entry!.contentRect
      if (width > 0 && height > 0) setAspect(height / width)
    })
    watch.observe(svg)
    return () => watch.disconnect()
  }, [])
  const sky = useId().replaceAll(':', '')
  const left = racer.runner.x - behind
  const right = left + span
  const tall = span * aspect
  const deep = tall * soil
  const top = deep - tall
  const near = (a: number, b: number) => b > left - 1 && a < right + 1
  return (
    <svg className={css.scene} viewBox={`${f2(left)} ${f2(top)} ${f2(span)} ${f2(tall)}`} ref={ref} role="img" aria-label={label}>
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5a3fd0" />
          <stop offset="0.45" stopColor="#c8609f" />
          <stop offset="0.8" stopColor="#ff9a6b" />
          <stop offset="1" stopColor="#ffc46b" />
        </linearGradient>
      </defs>
      <Backdrop left={Math.round(left * 50) / 50} span={span} top={top} sky={sky} />
      <Ground pits={data.pits} left={left - 1} right={right + 1} soil={deep} />
      <Signs left={left} right={right} />
      {data.ledges
        .filter((l) => near(l.from, l.to))
        .map((ledge) => (
          <Plank key={`${ledge.from}${ledge.kind}`} ledge={ledge} />
        ))}
      {data.things
        .filter((t) => near(t.x - 1, t.x + 1))
        .map((thing) => (
          <ThingAt key={`${thing.x}${thing.kind}`} thing={thing} time={time} />
        ))}
      <Racer {...racer} />
    </svg>
  )
}
