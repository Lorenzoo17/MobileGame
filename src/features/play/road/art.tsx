import type { ReactNode } from 'react'
import type { Kind } from '../../../../shared/road.ts'

/*
 * I disegni della strada. Una corsia è larga 100; ogni disegno poggia a terra in (0, 0) e cresce verso l'alto.
 * w e h dicono quanto spazio prende.
 */

export const INK = '#1d1445'
export type Art = { w: number; h: number; art: ReactNode }

const shadow = (rx: number, ry = rx * 0.16) => <ellipse cy={-ry * 0.4} rx={rx} ry={ry} fill={INK} opacity="0.28" />
const edge = { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round', strokeLinecap: 'round' } as const

// ---------------------------------------------------------------- Gli ostacoli

const cone = (x: number, k: number) => (
  <g key={x} transform={`translate(${x} -3) scale(${k})`} {...edge}>
    <rect x="-19" y="-7" width="38" height="8" rx="3" fill="#d9542b" />
    <path d="M-12 -7L-4 -46Q0 -51 4 -46L12 -7Z" fill="#ff7a3d" />
    <path d="M-9.6 -19L-7.2 -31H7.2L9.6 -19Z" fill="#fff4e0" stroke="none" />
    <path d="M-12 -7L-4 -46Q0 -51 4 -46L12 -7Z" fill="none" />
  </g>
)
const wheel = (x: number, y: number, k = 1) => (
  <g key={x} transform={`translate(${x} ${y}) scale(${k})`}>
    <rect x="-8" y="-20" width="16" height="22" rx="6" fill="#2b2150" {...edge} />
  </g>
)

export const OBSTACLE: Record<Kind, Art> = {
  coni: {
    w: 100,
    h: 64,
    art: (
      <>
        {shadow(42)}
        {cone(-24, 0.95)}
        {cone(24, 0.95)}
        {cone(0, 1.12)}
      </>
    ),
  },
  transenna: {
    w: 100,
    h: 74,
    art: (
      <>
        {shadow(44)}
        <path d="M-34 -2V-58M34 -2V-58M-42 -2H-26M26 -2H42" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" />
        <path d="M-34 -2V-58M34 -2V-58M-42 -2H-26M26 -2H42" fill="none" stroke="#fff4e0" strokeWidth="4" strokeLinecap="round" />
        {[-58, -32].map((y) => (
          <g key={y} transform={`translate(0 ${y})`}>
            <rect x="-45" y="-10" width="90" height="20" rx="5" fill="#fff4e0" />
            <path d="M-40 10L-26 -10H-10L-24 10ZM-8 10L6 -10H22L8 10ZM24 10L38 -10H45V4L41 10Z" fill="#ff5a4e" />
            <rect x="-45" y="-10" width="90" height="20" rx="5" fill="none" {...edge} />
          </g>
        ))}
        {[-34, 34].map((x) => (
          <circle key={x} cx={x} cy="-71" r="5" fill="#ffd43b" {...edge} strokeWidth="2.5" />
        ))}
      </>
    ),
  },
  gomme: {
    w: 100,
    h: 74,
    art: (
      <>
        {shadow(42)}
        {[
          [-22, -12, '#ffffff'],
          [22, -12, '#ff5a4e'],
          [-22, -32, '#ff5a4e'],
          [22, -32, '#ffffff'],
          [0, -53, '#ffd43b'],
        ].map(([x, y, fill]) => (
          <g key={`${x}${y}`} transform={`translate(${x} ${y})`}>
            <rect x="-21" y="-11" width="42" height="21" rx="10" fill="#3a2f66" {...edge} />
            <rect x="-13" y="-4.5" width="26" height="8" rx="4" fill={fill as string} />
          </g>
        ))}
        <ellipse cy="-62" rx="12" ry="3.4" fill="#1d1445" />
      </>
    ),
  },
  // Il furgone dei gelati, visto da dietro.
  furgone: {
    w: 100,
    h: 122,
    art: (
      <>
        {shadow(46)}
        {wheel(-29, -1)}
        {wheel(29, -1)}
        <g {...edge}>
          <path d="M-41 -12V-78Q-41 -90 -29 -90H29Q41 -90 41 -78V-12Q41 -8 37 -8H-37Q-41 -8 -41 -12Z" fill="#ffa6d5" />
          <path d="M-41 -34H41V-12Q41 -8 37 -8H-37Q-41 -8 -41 -12Z" fill="#fff4e0" />
          <rect x="-29" y="-80" width="58" height="28" rx="6" fill="#74ccff" />
          <rect x="-13" y="-26" width="26" height="11" rx="3" fill="#ffd43b" />
        </g>
        <path d="M-20 -57L-9 -76M-9 -57L-1 -71" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" opacity="0.8" />
        <path
          d="M-41 -50H41V-44Q34 -36 27.4 -44Q20.5 -36 13.7 -44Q6.8 -36 0 -44Q-6.8 -36 -13.7 -44Q-20.5 -36 -27.4 -44Q-34 -36 -41 -44Z"
          fill="#ff5a4e"
          {...edge}
          strokeWidth="2.5"
        />
        {[-34, 34].map((x) => (
          <rect key={x} x={x - 4} y="-29" width="8" height="12" rx="3" fill="#ff5a4e" {...edge} strokeWidth="2.5" />
        ))}
        {/* Il cono gigante sul tetto. */}
        <g {...edge}>
          <path d="M-9 -103L0 -87L9 -103Z" fill="#f0a44b" />
          <circle cy="-108" r="11" fill="#fff4e0" />
          <circle cx="4" cy="-118.5" r="3.5" fill="#ff5a4e" strokeWidth="2" />
        </g>
      </>
    ),
  },
  taxi: {
    w: 100,
    h: 88,
    art: (
      <>
        {shadow(46)}
        {wheel(-30, -1)}
        {wheel(30, -1)}
        <g {...edge}>
          <path d="M-29 -42L-22 -66Q-20 -72 -13 -72H13Q20 -72 22 -66L29 -42Z" fill="#ffd43b" />
          <path d="M-22 -44L-17 -62Q-16 -65 -12 -65H12Q16 -65 17 -62L22 -44Z" fill="#74ccff" />
          <path d="M-43 -14V-32Q-43 -44 -31 -44H31Q43 -44 43 -32V-14Q43 -9 38 -9H-38Q-43 -9 -43 -14Z" fill="#ffd43b" />
          <rect x="-13" y="-82" width="26" height="11" rx="4" fill="#fff4e0" />
          <rect x="-13" y="-23" width="26" height="10" rx="3" fill="#fff4e0" />
        </g>
        <path d="M-42 -33H-28V-26H-14V-33H0V-26H14V-33H28V-26H42" fill="none" stroke={INK} strokeWidth="0" />
        {[-28, -14, 0, 14].map((x, i) => (
          <rect key={x} x={x} y={i % 2 ? -32 : -38} width="14" height="6" fill={INK} />
        ))}
        {[-36, 36].map((x) => (
          <rect key={x} x={x - 4.5} y="-36" width="9" height="11" rx="3" fill="#ff5a4e" {...edge} strokeWidth="2.5" />
        ))}
      </>
    ),
  },
  // Un pallone da spiaggia gigante: l'ombra resta a terra, il pallone saltella (vedi Road).
  pallone: {
    w: 100,
    h: 84,
    art: (
      <>
        <circle cy="-40" r="37" fill="#fff4e0" {...edge} />
        <path d="M-6 -46Q-30 -52 -34.5 -54A37 37 0 0 1 -12 -75Q-6 -62 -6 -46Z" fill="#ff5a4e" />
        <path d="M-6 -46Q-6 -62 6 -76.5A37 37 0 0 1 34 -55Q14 -50 -6 -46Z" fill="#ffd43b" />
        <path d="M-6 -46Q16 -44 36.5 -35A37 37 0 0 1 17 -7Q8 -26 -6 -46Z" fill="#3d9be9" />
        <path d="M-6 -46Q-6 -24 1 -3A37 37 0 0 1 -31 -20Q-22 -36 -6 -46Z" fill="#4be0b0" />
        <circle cx="-6" cy="-46" r="6" fill="#ffffff" {...edge} strokeWidth="2.5" />
        <circle cy="-40" r="37" fill="none" {...edge} />
      </>
    ),
  },
}

/** La freccia sopra al taxi: dice da che parte si sposta. */
export const ARROW = (
  <svg viewBox="-30 -22 60 44">
    <path d="M-24 -8H4V-19L26 0L4 19V8H-24Z" fill="#ff5a4e" stroke="#ffffff" strokeWidth="5" strokeLinejoin="round" paintOrder="stroke" />
    <path d="M-24 -8H4V-19L26 0L4 19V8H-24Z" fill="#ff5a4e" stroke={INK} strokeWidth="3" strokeLinejoin="round" />
  </svg>
)

// ---------------------------------------------------------------- Ai lati della strada

const tree = (crown: string, light: string) => (
  <>
    {shadow(40)}
    <path d="M-7 0L-5 -46H5L7 0Z" fill="#a8683c" />
    <circle cx="-24" cy="-62" r="27" fill={crown} />
    <circle cx="24" cy="-62" r="27" fill={crown} />
    <circle cy="-88" r="32" fill={crown} />
    <circle cx="-12" cy="-94" r="13" fill={light} />
    <circle cx="16" cy="-70" r="9" fill={light} />
  </>
)
const PALM = 'M0 0Q22 -20 52 -8Q58 -5 55 3Q36 -8 22 -4Q38 4 40 20Q41 27 34 27Q24 8 4 8Z'

export const SIDE: Record<string, Art> = {
  palma: {
    w: 150,
    h: 190,
    art: (
      <>
        {shadow(34)}
        <path d="M-9 0Q-2 -70 8 -142L20 -140Q14 -66 9 0Z" fill="#c98a4b" />
        <path d="M-6 -24L9 -22M-3 -52L11 -50M0 -80L14 -78M4 -108L17 -106" stroke="#9a6230" strokeWidth="4" strokeLinecap="round" />
        <g transform="translate(14 -146)">
          <g fill="#23925a">
            <path d={PALM} transform="rotate(-38)" />
            <path d={PALM} transform="scale(-1 1) rotate(-38)" />
          </g>
          <g fill="#2fb670">
            <path d={PALM} transform="rotate(4)" />
            <path d={PALM} transform="scale(-1 1) rotate(4)" />
          </g>
          <circle cx="-6" cy="8" r="7" fill="#8a5630" />
          <circle cx="7" cy="10" r="7" fill="#a8683c" />
        </g>
      </>
    ),
  },
  ombrellone: {
    w: 130,
    h: 120,
    art: (
      <>
        {shadow(50)}
        <path d="M0 -2V-96" stroke="#fff4e0" strokeWidth="6" strokeLinecap="round" />
        <path
          d="M-58 -62Q-50 -112 0 -112Q50 -112 58 -62Q48 -70 38.7 -62Q29 -70 19.3 -62Q9.7 -70 0 -62Q-9.7 -70 -19.3 -62Q-29 -70 -38.7 -62Q-48 -70 -58 -62Z"
          fill="#ff5a4e"
        />
        <path
          d="M-38.7 -62Q-34 -100 0 -112Q-16 -96 -19.3 -62Q-29 -70 -38.7 -62ZM38.7 -62Q34 -100 0 -112Q16 -96 19.3 -62Q29 -70 38.7 -62Z"
          fill="#fff4e0"
        />
        <circle cy="-113" r="5" fill="#ffd43b" />
        <path d="M14 -4L20 -20L52 -14L50 -2Z" fill="#74ccff" />
      </>
    ),
  },
  albero: { w: 120, h: 130, art: tree('#5fae4e', '#8acb6c') },
  fieno: {
    w: 100,
    h: 70,
    art: (
      <>
        {shadow(42)}
        <rect x="-38" y="-58" width="76" height="56" rx="26" fill="#e8b04a" />
        <circle cy="-30" r="25" fill="#f6cf77" />
        <path
          d="M0 -30a4 4 0 0 1 8 0a9 9 0 0 1 -18 0a14 14 0 0 1 28 0"
          fill="none"
          stroke="#d1913a"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
      </>
    ),
  },
  girasole: {
    w: 80,
    h: 100,
    art: (
      <>
        {shadow(26)}
        <path
          d="M0 0V-62M0 -22Q18 -38 26 -30Q18 -18 0 -14M0 -32Q-18 -48 -26 -40Q-18 -28 0 -24"
          fill="#4f9d45"
          stroke="#4f9d45"
          strokeWidth="5"
        />
        {Array.from({ length: 10 }, (_, i) => (
          <ellipse key={i} cy="-20" rx="7" ry="11" fill="#ffc531" transform={`translate(0 -70) rotate(${i * 36})`} />
        ))}
        <circle cy="-70" r="13" fill="#8a5630" />
      </>
    ),
  },
  tendone: {
    w: 210,
    h: 170,
    art: (
      <>
        {shadow(92, 10)}
        <path d="M-74 0V-66H74V0Z" fill="#fff4e0" />
        <path d="M-74 0V-66H-52V0ZM-30 0V-66H-8V0ZM14 0V-66H36V0ZM56 0V-66H74V0Z" fill="#ff8270" />
        <path d="M-20 0V-34Q0 -58 20 -34V0Z" fill="#4a2f7d" />
        <path d="M-92 -62Q-30 -84 0 -146Q30 -84 92 -62Z" fill="#ff8270" />
        <path d="M-50 -76Q-16 -100 0 -146Q-4 -100 -16 -68ZM50 -76Q16 -100 0 -146Q4 -100 16 -68Z" fill="#fff4e0" />
        <path
          d="M-92 -62H92L80 -50L68 -62L56 -50L44 -62L32 -50L20 -62L8 -50L-4 -62L-16 -50L-28 -62L-40 -50L-52 -62L-64 -50L-76 -62L-84 -50Z"
          fill="#ffd43b"
        />
        <path d="M0 -146V-166L22 -158L0 -150" fill="#4be0b0" stroke="#fff4e0" strokeWidth="3" strokeLinejoin="round" />
      </>
    ),
  },
  lampione: {
    w: 90,
    h: 180,
    art: (
      <>
        {shadow(20)}
        <circle cy="-150" r="30" fill="#ffe27a" opacity="0.35" />
        <path d="M0 0V-128" stroke="#2b2150" strokeWidth="8" strokeLinecap="round" />
        <path d="M-10 0H10" stroke="#2b2150" strokeWidth="12" strokeLinecap="round" />
        <circle cy="-148" r="17" fill="#fff1a8" />
        <path d="M-12 -164H12L6 -172H-6Z" fill="#2b2150" />
        <path d="M0 -112L30 -108V-84L20 -90L10 -84V-110Z" fill="#ff8270" />
      </>
    ),
  },
}

/** L'arco che attraversa la strada ogni tot metri, con le bandierine. */
export const Gate = ({ text }: { text: string }) => (
  <svg viewBox="-200 -250 400 254">
    <path d="M-184 0V-214M184 0V-214" stroke={INK} strokeWidth="20" strokeLinecap="round" />
    <path d="M-184 0V-214M184 0V-214" stroke="#fff4e0" strokeWidth="13" strokeLinecap="round" />
    <rect x="-190" y="-246" width="380" height="60" rx="16" fill="#ff5a4e" stroke={INK} strokeWidth="4" />
    <path
      d={Array.from({ length: 12 }, (_, i) => `M${-186 + i * 31} -184h31l-15.5 24z`).join('')}
      fill="#ffd43b"
      stroke={INK}
      strokeWidth="3"
      strokeLinejoin="round"
    />
    <text y="-203" textAnchor="middle" fontSize="42" fontWeight="900" fill="#ffffff">
      {text}
    </text>
  </svg>
)

// ---------------------------------------------------------------- La macchina

/** La decappottabile vista da dietro, del colore di chi guida; driver è la sua sagoma, larga 100. */
export const Car = ({ color, driver }: { color: string; driver: ReactNode }) => (
  <svg viewBox="-56 -106 112 112">
    {shadow(50)}
    {wheel(-34, 0, 1.1)}
    {wheel(34, 0, 1.1)}
    {/* Il parabrezza, chi guida, e il sedile davanti a lui. */}
    <path d="M-30 -44L-24 -66H24L30 -44Z" fill="#bfe8ff" {...edge} />
    <g transform="translate(0 -66) scale(0.52) translate(-50 -50)">
      <g fill={color} stroke={INK} strokeWidth="11" strokeLinejoin="round" paintOrder="stroke">
        {driver}
      </g>
      <g fill={color}>{driver}</g>
      <g fill="#ffffff" opacity="0.25" transform="translate(30 14) scale(0.22)">
        <ellipse cx="50" cy="60" rx="50" ry="34" />
      </g>
    </g>
    <g {...edge}>
      <rect x="-19" y="-52" width="38" height="16" rx="8" fill="#fff4e0" />
      <path d="M-47 -13V-30Q-47 -43 -34 -43H34Q47 -43 47 -30V-13Q47 -8 42 -8H-42Q-47 -8 -47 -13Z" fill={color} />
      <path d="M-49 -19H49V-12Q49 -7 44 -7H-44Q-49 -7 -49 -12Z" fill="#eef0fb" />
      <rect x="-15" y="-34" width="30" height="12" rx="3" fill="#ffd43b" />
    </g>
    <path d="M-34 -38H-22M22 -38H34" stroke="#ffffff" strokeWidth="4" strokeLinecap="round" opacity="0.6" />
    {[-36, 36].map((x) => (
      <circle key={x} cx={x} cy="-28" r="6" fill="#ff5a4e" {...edge} strokeWidth="2.5" />
    ))}
  </svg>
)
