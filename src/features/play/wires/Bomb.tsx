import { useMemo, type CSSProperties } from 'react'
import { CONFETTI, INK } from './look.ts'
import css from './wiresClient.module.css'

/** La bomba di coriandoli in fondo alla miccia: tonda, con la faccina. */
export const Bomb = ({ size = 40, scared = false }: { size?: number; scared?: boolean }) => (
  <svg width={size} height={size} viewBox="-20 -20 40 40" aria-hidden="true">
    <rect x={9} y={-7} width={10} height={9} rx={2.5} transform="rotate(-18)" fill="#ffd43b" stroke={INK} strokeWidth={2.4} />
    <circle cx={-2} cy={2} r={15} fill="#3a2f7d" stroke={INK} strokeWidth={2.6} />
    <path d="M -12 -2 A 11 11 0 0 1 -5 -8" fill="none" stroke="#8f84e0" strokeWidth={3} strokeLinecap="round" />
    <circle cx={-7} cy={2} r={scared ? 3.4 : 2.6} fill="#ffffff" />
    <circle cx={3} cy={2} r={scared ? 3.4 : 2.6} fill="#ffffff" />
    <circle cx={-6.6} cy={2.2} r={1.3} fill={INK} />
    <circle cx={3.4} cy={2.2} r={1.3} fill={INK} />
    {scared ? (
      <circle cx={-2} cy={9} r={2.4} fill="#ff8270" />
    ) : (
      <path d="M -5.5 7.5 Q -2 10.5 1.5 7.5" fill="none" stroke="#ffffff" strokeWidth={2} strokeLinecap="round" />
    )}
  </svg>
)

const PIECES = 90

/** Lo scoppio: un lampo e i coriandoli che volano via e ricadono. */
export function Burst() {
  const pieces = useMemo(
    () =>
      Array.from({ length: PIECES }, (_, i) => {
        const angle = Math.random() * 2 * Math.PI
        const far = 60 + Math.random() * 240
        return {
          '--x': `${Math.cos(angle) * far}px`,
          '--y': `${Math.sin(angle) * far - 60}px`,
          '--turn': `${Math.random() * 1_400 - 700}deg`,
          background: CONFETTI[i % CONFETTI.length],
          width: 7 + (i % 3) * 3,
          height: i % 4 ? 12 : 8,
          borderRadius: i % 5 ? 2 : 999,
          animationDelay: `${Math.random() * 90}ms`,
        } as CSSProperties
      }),
    [],
  )
  return (
    <div className={css.burst} aria-hidden="true">
      <i className={css.flash} />
      {pieces.map((style, i) => (
        <i key={i} className={css.confetto} style={style} />
      ))}
    </div>
  )
}
