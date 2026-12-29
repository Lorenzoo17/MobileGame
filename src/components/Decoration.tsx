import { useId, type ReactNode } from 'react'
import type { DecorationId } from '../../shared/achievements.ts'
import styles from './Decoration.module.css'

const SUN = '#ffd43b'
const PINK = '#ff8fc7'
const MINT = '#7ee0b8'
const SKY = '#8ecbff'

/** Una stella a cinque punte centrata in cx, cy. */
function star(cx: number, cy: number, r: number) {
  const points = Array.from({ length: 10 }, (_, i) => {
    const radius = i % 2 === 0 ? r : r * 0.45
    const angle = (Math.PI / 5) * i - Math.PI / 2
    return `${(cx + radius * Math.cos(angle)).toFixed(1)},${(cy + radius * Math.sin(angle)).toFixed(1)}`
  })
  return <polygon points={points.join(' ')} />
}

const balloon = (x: number, y: number, color: string) => (
  <g>
    <path d={`M${x} ${y + 12}q-3 7 1 14`} className={styles.string} strokeWidth="1.2" />
    <ellipse cx={x} cy={y} rx="8" ry="10" fill={color} />
    <path d={`M${x - 2} ${y + 10}h4l-2 3z`} fill={color} />
    <ellipse cx={x - 3} cy={y - 4} rx="2" ry="3" fill="#fff" opacity="0.5" />
  </g>
)

type Pattern = { width: number; height: number; strip?: boolean; body: ReactNode }

/** Ogni decorazione è un motivo che si ripete: in una striscia in alto, o su tutto lo spazio. */
const PATTERNS: Record<Exclude<DecorationId, 'oro'>, Pattern> = {
  bandierine: {
    width: 81,
    height: 26,
    strip: true,
    body: (
      <>
        <path d="M0 3q13.5 5 27 0t27 0 27 0" className={styles.string} strokeWidth="1.5" />
        <path d="M3 4.5 13.5 22 24 4.5z" fill={SUN} />
        <path d="M30 4.5 40.5 22 51 4.5z" className={styles.pale} />
        <path d="M57 4.5 67.5 22 78 4.5z" fill={PINK} />
      </>
    ),
  },
  lucine: {
    width: 40,
    height: 26,
    strip: true,
    body: (
      <>
        <path d="M0 4q20 10 40 0" className={styles.string} strokeWidth="1.5" />
        <circle cx="20" cy="14" r="8" fill={SUN} opacity="0.3" />
        <circle cx="20" cy="14" r="4.5" fill={SUN} />
      </>
    ),
  },
  stelle: {
    width: 84,
    height: 60,
    body: (
      <g className={styles.pale}>
        {star(14, 14, 7)}
        {star(58, 42, 5)}
        {star(70, 10, 3)}
      </g>
    ),
  },
  palloncini: {
    width: 110,
    height: 84,
    body: (
      <>
        {balloon(16, 18, PINK)}
        {balloon(70, 50, MINT)}
        {balloon(92, 14, SUN)}
      </>
    ),
  },
  coriandoli: {
    width: 64,
    height: 52,
    body: (
      <>
        <rect x="6" y="8" width="7" height="3.5" rx="1" fill={SUN} transform="rotate(25 9 10)" />
        <rect x="38" y="4" width="7" height="3.5" rx="1" fill={PINK} transform="rotate(-30 41 6)" />
        <rect x="22" y="30" width="7" height="3.5" rx="1" fill={MINT} transform="rotate(60 25 32)" />
        <rect x="50" y="36" width="7" height="3.5" rx="1" fill={SKY} transform="rotate(10 53 38)" />
        <circle cx="30" cy="16" r="2" className={styles.pale} />
        <circle cx="8" cy="44" r="2" fill={SUN} />
      </>
    ),
  },
}

/**
 * La decorazione del bancone, sopra il suo tendone o la testata. Il contenitore deve essere posizionato;
 * se ha data-light le parti bianche prendono il colore del gruppo, per vedersi anche sul fondo chiaro.
 * L'insegna d'oro è una cornice; il nome dorato lo colora chi la usa (data-decoration="oro").
 */
export function Decoration({ id, compact }: { id: DecorationId | null; /** Più piccola, per le strisce basse. */ compact?: boolean }) {
  const patternId = useId()
  if (!id) return null
  if (id === 'oro') {
    return (
      <svg className={`${styles.decoration} ${styles.gold}`} aria-hidden="true">
        <rect width="100%" height="100%" fill="none" stroke={SUN} strokeWidth="8" />
      </svg>
    )
  }
  const { width, height, strip, body } = PATTERNS[id]
  return (
    <svg
      className={[styles.decoration, strip ? styles.strip : styles.spread, compact && styles.compact].filter(Boolean).join(' ')}
      aria-hidden="true"
    >
      <pattern
        id={patternId}
        width={width}
        height={height}
        patternUnits="userSpaceOnUse"
        patternTransform={compact ? 'scale(0.6)' : undefined}
      >
        {body}
      </pattern>
      <rect width="100%" height="100%" fill={`url(#${patternId})`} />
    </svg>
  )
}
