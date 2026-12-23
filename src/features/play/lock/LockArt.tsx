import type { Lock, Play } from '../../../../shared/lock.ts'
import css from './LockArt.module.css'

/*
 * La serratura vista da davanti, con il centro nello zero: fuori la corona dove gira la forcina, poi l'anello dorato, e in
 * mezzo il cilindro che gira con la sua chiavetta. Gli angoli sono in gradi: 0 in alto, in senso orario.
 */

export const INK = '#1d1445'
/** Quanto è larga la serratura, dal centro al bordo. */
export const RADIUS = 152
/** La corona dove passa la punta colorata della forcina. */
const TRACK = 128

const point = (r: number, degrees: number) => {
  const a = (degrees * Math.PI) / 180
  return `${(r * Math.sin(a)).toFixed(2)} ${(-r * Math.cos(a)).toFixed(2)}`
}
const arc = (r: number, from: number, to: number) => `M ${point(r, from)} A ${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${point(r, to)}`

/** Muove la serratura e la forcina, un fotogramma dopo l'altro, senza ridisegnare tutto. */
export function moveLock(svg: Element, angle: number, turned: number) {
  svg.querySelector('[data-part=pin]')?.setAttribute('transform', `rotate(${(angle / 10).toFixed(2)})`)
  svg.querySelector('[data-part=barrel]')?.setAttribute('transform', `rotate(${(turned * 90).toFixed(2)})`)
}

type Props = {
  lock: Lock
  stage: number
  tries: Play['tries']
  /** Dov'è la forcina, in decimi di grado, e quanto ha girato la serratura (da 0 a 1). */
  angle: number
  turned: number
  /** Bloccata: trema tutto. */
  jammed?: boolean
  broken?: boolean
  /** Fa vedere dov'era il punto giusto. */
  answer?: boolean
}

export function LockArt({ lock, stage, tries, angle, turned, jammed = false, broken = false, answer = false }: Props) {
  const span = lock.span / 10
  const spot = lock.spots[stage]! / 10
  const sweet = Math.max(lock.sweet / 10, 2.5)
  return (
    <g className={jammed ? css.jammed : undefined}>
      <circle r={RADIUS - 3} fill="#ffc94d" stroke={INK} strokeWidth={6} />
      <path d={arc(RADIUS - 11, -62, -18)} fill="none" stroke="#fff0b8" strokeWidth={5} strokeLinecap="round" />
      {/* La corona: chiara dove la forcina può andare. */}
      <circle r={TRACK} fill="none" stroke={INK} strokeWidth={33} />
      <path d={arc(TRACK, -span, span)} fill="none" stroke="#5b49c4" strokeWidth={22} strokeLinecap="round" />
      {Array.from({ length: Math.floor(span / 15) * 2 + 1 }, (_, i) => (i - Math.floor(span / 15)) * 15).map((a) => (
        <path
          key={a}
          d={`M ${point(TRACK - 7, a)} L ${point(TRACK + (a % 45 ? 2 : 7), a)}`}
          stroke="#8f7fe8"
          strokeWidth={3}
          strokeLinecap="round"
        />
      ))}
      {answer && <path d={arc(TRACK, spot - sweet, spot + sweet)} fill="none" stroke="#5fe07c" strokeWidth={22} />}
      {/* I segni delle prove già fatte: più la serratura ha girato, più sono grandi e chiari. */}
      {tries.slice(answer ? -9 : -lock.marks).map((one, i) => {
        const [x, y] = point(TRACK, one.angle / 10).split(' ')
        return (
          <circle
            key={i}
            cx={x}
            cy={y}
            r={4.5 + one.turned * 6}
            fill={one.turned > 0.55 ? '#ffd43b' : one.turned > 0.2 ? '#ff9a4d' : '#ef4a55'}
            stroke={INK}
            strokeWidth={3}
          />
        )
      })}
      <circle r={105} fill="#e8a72f" stroke={INK} strokeWidth={5} />
      <circle r={94} fill="#ffc94d" stroke={INK} strokeWidth={4} />
      {[45, 135, 225, 315].map((a) => {
        const [x, y] = point(99.5, a).split(' ')
        return <circle key={a} cx={x} cy={y} r={3.4} fill={INK} />
      })}
      <g data-part="barrel" transform={`rotate(${turned * 90})`}>
        <circle r={80} fill="#e8434f" stroke={INK} strokeWidth={6} />
        <path d={arc(67, -70, -20)} fill="none" stroke="#ff9a92" strokeWidth={7} strokeLinecap="round" />
        {[0, 90, 180, 270].map((a) => (
          <path key={a} d={`M ${point(72, a + 45)} L ${point(58, a + 45)}`} stroke="#b92b3b" strokeWidth={6} strokeLinecap="round" />
        ))}
        <circle r={44} fill="#ffd9a0" stroke={INK} strokeWidth={5} />
        <circle cy={-7} r={17} fill={INK} />
        <path d="M -9 2 L 9 2 L 13 33 L -13 33 Z" fill={INK} />
        {/* La leva che fa girare il cilindro. */}
        <g transform="rotate(24)">
          <path d="M 0 18 L 0 92" stroke={INK} strokeWidth={17} strokeLinecap="round" />
          <path d="M 0 18 L 0 92" stroke="#cbd6f5" strokeWidth={8} strokeLinecap="round" />
          <rect x={-14} y={84} width={28} height={58} rx={13} fill="#4aa8ff" stroke={INK} strokeWidth={5} />
          <path d="M -5 97 L -5 127" stroke="#a8d8ff" strokeWidth={5} strokeLinecap="round" />
        </g>
      </g>
      <g data-part="pin" transform={`rotate(${angle / 10})`}>
        <g className={jammed ? css.bending : undefined}>
          <Pin broken={broken} />
        </g>
      </g>
    </g>
  )
}

/** La forcina: due fili dorati che si uniscono, e una stellina rosa che dice dove si trova. */
const Pin = ({ broken }: { broken: boolean }) => (
  <>
    {[
      { color: INK, width: 13 },
      { color: '#fff3d6', width: 5.5 },
    ].map(({ color, width }) => (
      <g key={color} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" strokeLinejoin="round">
        <path d="M -4 6 L -5 -52" />
        <g className={broken ? css.broken : undefined}>
          <path d="M -5 -60 L -6 -104 M 6 -58 L 6 -104 M 5 -44 L 6 -58" />
        </g>
      </g>
    ))}
    <g className={broken ? css.broken : undefined}>
      <path
        d="M 0 -149 L 6 -135 L 21 -133.500 L 10 -123.500 L 13.500 -108.500 L 0 -116.500 L -13.500 -108.500 L -10 -123.500 L -21 -133.500 L -6 -135 Z"
        fill="#ff8fc7"
        stroke={INK}
        strokeWidth={5}
        strokeLinejoin="round"
      />
      <circle cy={-128} r={4.5} fill="#ffffff" />
    </g>
  </>
)
