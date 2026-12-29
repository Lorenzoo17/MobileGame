import type { Ref } from 'react'
import { INK } from './Quick.tsx'

/* Le galline del Pollaio e delle Uova al volo. */

export const PLUMES = [
  { body: '#fff8ea', wing: '#ffe0b0' },
  { body: '#f2a35e', wing: '#d97f3a' },
  { body: '#b9694a', wing: '#934a30' },
] as const
const RED = '#ff4d5e'

/** Di fianco, che cammina verso destra: larga circa 16, con i piedi in (0, 0). legs: le due zampe, da far girare. */
export function HenSide({ plume, legs }: { plume: number; legs?: Ref<SVGGElement> }) {
  const { body, wing } = PLUMES[plume % PLUMES.length]!
  return (
    <g stroke={INK} strokeWidth=".8" strokeLinejoin="round" strokeLinecap="round">
      <g ref={legs} fill="none" stroke="#e07b1c" strokeWidth="1.1">
        <path d="M0 0V3.6h1.5" transform="translate(-1.6 -3.6)" />
        <path d="M0 0V3.6h1.5" transform="translate(1.2 -3.6)" />
      </g>
      <path d="M2-13.4q-1-2 .7-2.4q.7-1.6 1.9-.2q1.8-.6 1.5 1.4q.4 1.2-.7 1.8z" fill={RED} />
      <path d="M6-12.8l3 1.2-3 1.1z" fill="#ff9f2e" />
      <path d="M-8-11.6Q-6.4-12.2-5.3-9.7Q-2.6-8.1 .5-10.2Q.9-14.6 3.9-14.6Q6.9-14.4 6.7-10.8Q7.6-3 .6-2.8Q-7.8-2.8-8-11.6z" fill={body} />
      <path d="M5.4-10.4q1.6.4 1 2q-1.2.8-1.8-.6z" fill={RED} strokeWidth=".6" />
      <path d="M-4.8-8Q-4.2-3.9-.6-4.3Q2.2-4.8 1.6-8Q-1.6-6.6-4.8-8z" fill={wing} />
      <circle cx="4.3" cy="-12.1" r=".75" fill={INK} stroke="none" />
    </g>
  )
}

/** Di fronte, accovacciata: larga circa 15, seduta su (0, 0). */
export function HenFront({ plume, asleep = false }: { plume: number; asleep?: boolean }) {
  const { body, wing } = PLUMES[plume % PLUMES.length]!
  return (
    <g stroke={INK} strokeWidth=".8" strokeLinejoin="round" strokeLinecap="round">
      <path d="M-2.3-13.6q-.9-2 .7-2.3q.6-1.6 1.7-.2q1.9-.5 1.6 1.4q.4 1-.6 1.5z" fill={RED} />
      <path d="M-7 .4Q-8.4-6.6-4-9.6Q-3.9-14 0-14T4-9.6Q8.4-6.6 7 .4z" fill={body} />
      <path d="M-7 .2Q-8.2-5.6-5-7.6Q-3-3.4-4.6.3zM7 .2Q8.2-5.6 5-7.6Q3-3.4 4.6.3z" fill={wing} />
      <path d="M-.9-8.4Q-1.4-6.4 0-6.2T.9-8.4z" fill={RED} strokeWidth=".6" />
      <path d="M-1.5-9.6L0-8l1.5-1.6L0-10.7z" fill="#ff9f2e" />
      {asleep ? (
        <path d="M-2.9-11q.8.8 1.6 0M1.3-11q.8.8 1.6 0" fill="none" />
      ) : (
        <g fill={INK} stroke="none">
          <circle cx="-2.1" cy="-11.2" r=".75" />
          <circle cx="2.1" cy="-11.2" r=".75" />
        </g>
      )}
    </g>
  )
}
