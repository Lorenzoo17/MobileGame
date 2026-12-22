import type { AvatarDto } from '../../../../shared/api.ts'
import { Avatar } from '../../../components/Avatar.tsx'
import css from './Musician.module.css'

/** Il colore di ogni corsia: tromba, fisarmonica, tamburo. */
export const LANE_COLORS = ['#ffd43b', '#ff8270', '#74ccff'] as const
export const LANE_NAMES = ['Tromba', 'Fisarmonica', 'Tamburo'] as const

const INK = '#1d1445'

/** Gli strumenti, davanti alla faccia di chi li suona. blow va da 0 (fermo) a 1 (sta suonando). */
function Instrument({ lane, blow }: { lane: number; blow: number }) {
  if (lane === 0) {
    return (
      <g transform={`rotate(${-6 - blow * 12} 50 66)`}>
        <path d="M50 64h26M58 64v14h22v-14" fill="none" stroke={INK} strokeWidth="13" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M50 64h26M58 64v14h22v-14" fill="none" stroke="#ffd43b" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M80 58q16 -2 24 -14v40q-8 -12 -24 -14z" fill="#ffd43b" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
        <ellipse cx="104" cy="64" rx={6 + blow * 2} ry="21" fill="#b5820f" stroke={INK} strokeWidth="3" />
        {[62, 69, 76].map((x) => (
          <rect key={x} x={x - 2.5} y={52 + (blow > 0.4 ? 3 : 0)} width="5" height="9" rx="2" fill="#fff4e0" stroke={INK} strokeWidth="2" />
        ))}
        <circle cx="49" cy="64" r="5" fill="#fff4e0" stroke={INK} strokeWidth="3" />
      </g>
    )
  }
  if (lane === 1) {
    const w = 17 + blow * 9
    const folds = 5
    return (
      <g>
        <rect x={50 - w} y="67" width={w * 2} height="28" fill="#fff4e0" stroke={INK} strokeWidth="3" />
        {Array.from({ length: folds }, (_, i) => {
          const x = 50 - w + ((i + 0.5) * w * 2) / folds
          return <path key={i} d={`M${x} 67v28`} stroke="#e5484d" strokeWidth={(w * 2) / folds / 2} />
        })}
        <path d={`M${50 - w} 67h${w * 2}M${50 - w} 95h${w * 2}`} stroke={INK} strokeWidth="3" />
        {[-1, 1].map((side) => (
          <g key={side} transform={`translate(${50 + side * (w + 8)} 81) rotate(${side * (4 + blow * 6)})`}>
            <rect x="-9" y="-18" width="18" height="36" rx="5" fill="#e5484d" stroke={INK} strokeWidth="3" />
            {[-10, -3, 4, 11].map((y) => (
              <rect key={y} x="-4" y={y - 2} width="8" height="4" rx="1.5" fill={side < 0 ? '#ffffff' : '#ffd43b'} />
            ))}
          </g>
        ))}
      </g>
    )
  }
  // Le bacchette stanno su, e scendono quando suona.
  const lift = 34 * (1 - blow)
  return (
    <g>
      <path d="M20 74v20a30 10 0 0 0 60 0v-20z" fill="#2f7fe0" stroke={INK} strokeWidth="3" />
      <path d="M21 77l10 24 10-20 9 23 9-23 10 20 10-24" fill="none" stroke="#fff4e0" strokeWidth="3" strokeLinejoin="round" />
      <ellipse cx="50" cy="74" rx="30" ry="9" fill="#fff4e0" stroke={INK} strokeWidth="3" />
      {[-1, 1].map((side) => (
        <g key={side} transform={`rotate(${side * lift} ${50 + side * 36} 72)`}>
          <path d={`M${50 + side * 38} 70L${50 + side * 10} 71`} stroke={INK} strokeWidth="8" strokeLinecap="round" />
          <path d={`M${50 + side * 38} 70L${50 + side * 10} 71`} stroke="#ffa63d" strokeWidth="4" strokeLinecap="round" />
        </g>
      ))}
    </g>
  )
}

type Props = { avatar: AvatarDto; lane: number; blow?: number; label?: string }

/** Un musicista della banda: l'avatar con il suo strumento. */
export const Musician = ({ avatar, lane, blow = 0, label }: Props) => (
  <span className={css.musician} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}>
    <Avatar avatar={avatar} size={100} />
    <svg viewBox="0 0 100 100" overflow="visible">
      <Instrument lane={lane} blow={blow} />
    </svg>
  </span>
)
