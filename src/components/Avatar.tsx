import type { ReactNode } from 'react'
import type { AvatarDto } from '../../shared/api.ts'
import type { AvatarShape } from '../../shared/avatar.ts'
import { AVATAR_FILL, edgeOf } from '../styles/theme.ts'
import styles from './Avatar.module.css'

const INK = '#1d1445'

const petals = Array.from({ length: 8 }, (_, i) => {
  const angle = (i * Math.PI) / 4
  return <circle key={i} cx={50 + Math.cos(angle) * 30} cy={50 + Math.sin(angle) * 30} r="17" />
})

const eye = (cx: number, cy: number) => <ellipse cx={cx} cy={cy} rx="5" ry="7" fill={INK} />
const line = (d: string) => <path d={d} fill="none" stroke={INK} strokeWidth="5.5" strokeLinecap="round" />

/** Ogni personaggio ha una sagoma e un'espressione sue; il colore lo sceglie chi gioca. */
const CHARACTERS: Record<AvatarShape, { body: ReactNode; face: ReactNode }> = {
  tondo: {
    body: <circle cx="50" cy="50" r="46" />,
    face: (
      <>
        {eye(37, 45)}
        {eye(63, 45)}
        {line('M36 61q14 13 28 0')}
      </>
    ),
  },
  quadro: {
    body: <rect x="7" y="7" width="86" height="86" rx="25" />,
    face: (
      <>
        <circle cx="36" cy="44" r="11" fill="#fff" />
        <circle cx="64" cy="44" r="11" fill="#fff" />
        {eye(39, 45)}
        {eye(67, 45)}
        {line('M41 68h18')}
      </>
    ),
  },
  fiore: {
    body: (
      <>
        <circle cx="50" cy="50" r="32" />
        {petals}
      </>
    ),
    face: (
      <>
        {line('M32 48q6-9 12 0')}
        {line('M56 48q6-9 12 0')}
        {line('M40 60q10 10 20 0')}
      </>
    ),
  },
  fantasma: {
    body: <path d="M10 48a40 42 0 0 1 80 0v42q-10 9-20 0t-20 0-20 0-20 0z" />,
    face: (
      <>
        {eye(37, 43)}
        {eye(63, 43)}
        <ellipse cx="50" cy="63" rx="6" ry="8" fill={INK} />
      </>
    ),
  },
  trifoglio: {
    body: (
      <>
        <circle cx="50" cy="31" r="27" />
        <circle cx="29" cy="66" r="27" />
        <circle cx="71" cy="66" r="27" />
        <circle cx="50" cy="54" r="22" />
      </>
    ),
    face: (
      <>
        {eye(39, 47)}
        {line('M56 47h12')}
        {line('M39 62q12 11 23-1')}
      </>
    ),
  },
  goccia: {
    body: <path d="M50 4c7 0 10 9 18 18 11 12 22 24 22 41 0 20-17 33-40 33S10 83 10 63c0-17 11-29 22-41C40 13 43 4 50 4z" />,
    face: (
      <>
        {line('M31 55h13')}
        {line('M56 55h13')}
        {eye(38, 60)}
        {eye(63, 60)}
        {line('M45 76q7 4 13-2')}
      </>
    ),
  },
}

/** Solo la sagoma, senza faccia: serve per i motivi decorativi. */
export const silhouetteOf = (shape: AvatarShape) => CHARACTERS[shape].body

/** Solo la faccia, in un quadrato 100 × 100: serve ai giochi che la mettono su altre forme. */
export const faceOf = (shape: AvatarShape) => CHARACTERS[shape].face

type Props = { avatar: AvatarDto; size?: number; label?: string }

export function Avatar({ avatar, size = 44, label }: Props) {
  const { body, face } = CHARACTERS[avatar.shape]
  const fill = AVATAR_FILL[avatar.color]
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      overflow="visible"
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      {/* Il bordo sta sotto: così se ne vede solo la parte esterna, anche nelle sagome fatte di più cerchi. */}
      <g className={styles.edge} style={{ stroke: edgeOf(fill) }}>
        {body}
      </g>
      <g fill={fill}>{body}</g>
      {face}
    </svg>
  )
}
