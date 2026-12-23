import { useId, type Ref } from 'react'
import { FULL, HITS, needleAt, slideAt, type Dial, type Kind } from '../../../../shared/popcorn.ts'
import css from './Gauge.module.css'

/*
 * Il quadrante della macchina: una fascia ad arco con i colori, l'ago che spunta dalla calotta, e intorno alla calotta
 * il tempo che resta. Il perno dell'ago è lo zero del disegno; le y vanno in giù.
 */

export const INK = '#1d1445'
export const COLORS: Record<Kind, string> = { verde: '#4cc96a', azzurro: '#4aa8ff', rosso: '#ef4a55' }
const LIGHTS: Record<Kind, string> = { verde: '#8ff0a4', azzurro: '#a8d8ff', rosso: '#ff8d93' }
/** L'arco va da −SPAN a SPAN gradi, partendo dall'alto. */
const SPAN = 56
const [INNER, OUTER] = [128, 184]
const HEAT = 113

export const angleOf = (position: number) => (position / FULL) * 2 * SPAN - SPAN
const point = (r: number, degrees: number) => {
  const a = (degrees * Math.PI) / 180
  return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`
}
const arc = (r: number, from: number, to: number) => `M ${point(r, from)} A ${r} ${r} 0 0 1 ${point(r, to)}`
/** Uno spicchio della fascia, da un angolo a un altro. */
const slice = (from: number, to: number, inner = INNER, outer = OUTER) =>
  `M ${point(outer, from)} A ${outer} ${outer} 0 0 1 ${point(outer, to)} L ${point(inner, to)} A ${inner} ${inner} 0 0 0 ${point(inner, from)} Z`

/** Quello che cambia a ogni fotogramma, scritto direttamente nel disegno. */
export function moveGauge(svg: SVGSVGElement, dial: Dial, t: number, heat: number) {
  svg.querySelector('[data-part=needle]')?.setAttribute('transform', `rotate(${angleOf(needleAt(dial, t)).toFixed(3)})`)
  svg.querySelector('[data-part=zones]')?.setAttribute('transform', `rotate(${((slideAt(dial, t) / FULL) * 2 * SPAN).toFixed(3)})`)
  svg.style.setProperty('--heat', heat.toFixed(4))
}

type Props = {
  dial: Dial
  /** Quanti colpi mancano al secchiello pieno. */
  left: number
  /** Dopo quanti ms si guarda il quadrante, e quanto tempo resta (da 0 a 1): il resto lo fa `moveGauge`. */
  t?: number
  heat?: number
  /** La luce accesa: verde dopo un colpo buono, rossa dopo uno sbagliato. */
  light?: 'buono' | 'vuoto' | 'bruciato' | null
  /** La fascia appena presa. */
  lit?: number | null
  label: string
  svg?: Ref<SVGSVGElement>
}

export function Gauge({ dial, left, t = 0, heat = 1, light = null, lit = null, label, svg }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const bad = light === 'vuoto' || light === 'bruciato'
  return (
    <svg
      ref={svg}
      viewBox="-178 -204 356 240"
      className={css.gauge}
      role="img"
      aria-label={label}
      style={{ '--heat': heat } as React.CSSProperties}
    >
      <defs>
        <clipPath id={`band${id}`}>
          <path d={slice(-SPAN, SPAN)} />
        </clipPath>
      </defs>
      {/* La cornice dorata, con le viti. */}
      <path d={slice(-SPAN, SPAN)} fill={INK} stroke={INK} strokeWidth={36} strokeLinejoin="round" />
      <path d={slice(-SPAN, SPAN)} fill="#ffc94d" stroke="#ffc94d" strokeWidth={25} strokeLinejoin="round" />
      <path d={arc(191, -SPAN + 2, SPAN - 2)} fill="none" stroke="#fff0b8" strokeWidth={4} strokeLinecap="round" />
      <path d={slice(-SPAN, SPAN)} fill="#fff3d6" stroke={INK} strokeWidth={8} strokeLinejoin="round" />
      <g clipPath={`url(#band${id})`}>
        {Array.from({ length: 29 }, (_, i) => (
          <path
            key={i}
            d={`M ${point(OUTER, i * 4 - SPAN)} L ${point(i % 7 ? OUTER - 13 : OUTER - 24, i * 4 - SPAN)}`}
            stroke="#d9c398"
            strokeWidth={3}
          />
        ))}
        <g data-part="zones" transform={`rotate(${(slideAt(dial, t) / FULL) * 2 * SPAN})`}>
          {dial.zones.map(({ kind, from, to }, i) => (
            <g key={i} className={lit === i ? css.lit : undefined}>
              <path d={slice(angleOf(from), angleOf(to))} fill={COLORS[kind]} stroke={INK} strokeWidth={3.5} />
              <path d={arc(OUTER - 11, angleOf(from) + 0.9, angleOf(to) - 0.9)} fill="none" stroke={LIGHTS[kind]} strokeWidth={7} />
              {kind === 'rosso' && (
                <path
                  d={arc(INNER + 14, angleOf(from) + 1.4, angleOf(to) - 1.4)}
                  fill="none"
                  stroke="#b92b3b"
                  strokeWidth={9}
                  strokeDasharray="4 5"
                />
              )}
              {kind === 'azzurro' && (
                <text transform={`rotate(${angleOf((from + to) / 2)}) translate(0 ${-INNER - 13})`} className={css.twice}>
                  ×2
                </text>
              )}
            </g>
          ))}
        </g>
      </g>
      {/* Il tempo che resta. */}
      <path d={arc(HEAT, -78, 78)} fill="none" stroke={INK} strokeWidth={17} strokeLinecap="round" />
      <path d={arc(HEAT, -78, 78)} fill="none" pathLength={1} strokeWidth={8} strokeLinecap="round" className={css.heat} />
      <g data-part="needle" transform={`rotate(${angleOf(needleAt(dial, t))})`}>
        <path d="M -6 -90 L -3 -190 L 0 -197 L 3 -190 L 6 -90 Z" fill="#ff5c3a" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
      </g>
      {dial.steam && <Steam from={angleOf(dial.steam[0])} to={angleOf(dial.steam[1])} />}
      {/* La calotta con i colpi che mancano e le due lampadine. */}
      <path d="M -99 32 L -99 0 A 99 99 0 0 1 99 0 L 99 32 Z" fill="#e8434f" stroke={INK} strokeWidth={6} strokeLinejoin="round" />
      <path d="M -84 -18 A 86 86 0 0 1 -30 -80" fill="none" stroke="#ff9a92" strokeWidth={7} strokeLinecap="round" />
      <rect x={-29} y={-58} width={58} height={66} rx={13} fill={INK} stroke="#ffc94d" strokeWidth={6} />
      <text y={-9} className={css.count}>
        {left}
      </text>
      {[
        { x: -62, on: bad, color: '#ff4b3a', off: '#8a2433' },
        { x: 62, on: light === 'buono', color: '#7dff8a', off: '#2c7a48' },
      ].map(({ x, on, color, off }) => (
        <g key={x}>
          {on && <circle cx={x} cy={-18} r={27} fill={color} opacity={0.45} />}
          <circle cx={x} cy={-18} r={17} fill={on ? color : off} stroke={INK} strokeWidth={5} />
          <circle cx={x - 5} cy={-24} r={4.5} fill="#ffffff" opacity={on ? 0.95 : 0.4} />
        </g>
      ))}
      {Array.from({ length: HITS }, (_, i) => (
        <circle key={i} cx={(i - 1) * 24} cy={21} r={6} fill={i < HITS - left ? '#ffd43b' : '#8a2433'} stroke={INK} strokeWidth={3} />
      ))}
    </svg>
  )
}

/** Gli sbuffi di vapore che nascondono l'ago: tante nuvolette lungo l'arco. */
function Steam({ from, to }: { from: number; to: number }) {
  const n = Math.max(3, Math.round((to - from) / 6.5))
  const spots = Array.from({ length: n }, (_, i) => from + 5 + ((to - from - 10) * i) / (n - 1))
  const puffs = spots.flatMap((a, i) => [
    { a, r: 184, size: i % 2 ? 22 : 19 },
    { a, r: 156, size: 23 },
    { a, r: 130, size: i % 2 ? 19 : 22 },
  ])
  return (
    <g className={css.steam}>
      {[INK, '#f4f7ff'].map((color, layer) => (
        <g key={color} fill={color}>
          {puffs.map(({ a, r, size }, i) => {
            const [x, y] = point(r, a).split(' ')
            return (
              <circle key={i} cx={x} cy={y} r={size - layer * 3.5} className={css.puff} style={{ animationDelay: `${-(i % 5) * 0.31}s` }} />
            )
          })}
        </g>
      ))}
      <path d={arc(170, from + 9, (from + to) / 2)} fill="none" stroke="#cbd6f5" strokeWidth={6} strokeLinecap="round" />
      <path d={arc(146, (from + to) / 2, to - 8)} fill="none" stroke="#cbd6f5" strokeWidth={6} strokeLinecap="round" />
    </g>
  )
}
