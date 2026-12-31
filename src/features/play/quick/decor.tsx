import { memo, useId, type ReactNode } from 'react'

/*
 * Gli elementi di scena dei giochi veloci: tende, alberi, lucine, nuvole, il sipario, il cavalletto. Stanno quasi sempre
 * nel disegno di sfondo, che resta fermo: si disegnano una volta sola e non pesano sulla partita.
 * Le unità sono quelle della scena (larga 100). I colori nascono da uno solo, così ogni gioco ha la sua tinta e quello
 * che sta dietro non ruba l'occhio al gioco.
 */

export const INK = '#1d1445'
export const YELLOW = '#ffd43b'
export const CORAL = '#ff5a5f'
export const MINT = '#4be0b0'
const FLAGS = [YELLOW, CORAL, MINT, '#74ccff', '#ffa6d5']

/** Un colore spostato verso un altro: part va da 0 a 100. */
export const mix = (color: string, other: string, part: number) => `color-mix(in oklab, ${color}, ${other} ${part}%)`
const idOf = (id: string) => id.replace(/[^a-zA-Z0-9_-]/g, '')

type Spot = readonly [x: number, y: number, size?: number]

// ---------------------------------------------------------------- Il cielo

/** Il filo di bandierine e, sotto, quello delle lampadine accese. */
export const Bunting = memo(function Bunting({ bulbs = true }: { bulbs?: boolean }) {
  return (
    <g>
      {bulbs && (
        <>
          <path d="M-2 5Q24 19 50 9 76 19 102 5" fill="none" stroke={INK} strokeWidth=".5" opacity=".55" />
          {Array.from({ length: 13 }, (_, i) => {
            const x = 3 + i * 7.8
            const t = x < 50 ? (x + 2) / 52 : (x - 50) / 52
            const [from, to] = x < 50 ? [5, 9] : [9, 5]
            const y = (1 - t) ** 2 * from + 2 * t * (1 - t) * 19 + t * t * to
            return (
              <g key={i} transform={`translate(${x} ${y + 1.2})`}>
                <circle r="2.7" fill={YELLOW} opacity=".22" />
                <circle r="1" fill="#fff1b8" />
              </g>
            )
          })}
        </>
      )}
      <path d="M-2 1Q50 16 102 1" fill="none" stroke={INK} strokeWidth=".6" opacity=".6" />
      {Array.from({ length: 11 }, (_, i) => {
        const x = 4 + i * 9.2
        const y = 1 + 30 * (x / 100) * (1 - x / 100)
        const color = FLAGS[i % FLAGS.length]!
        return (
          <g key={i} transform={`translate(${x} ${y})`}>
            <path d="M-3 0h6l-3 6.4z" fill={color} />
            <path d="M0 0h3L0 6.4z" fill={INK} opacity=".14" />
            <path d="M-3 0h6l-.5 1.1h-5z" fill="#fff" opacity=".45" />
          </g>
        )
      })}
    </g>
  )
})

const Cloud = ({ x, y, size = 1, color }: { x: number; y: number; size?: number; color: string }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <path d="M-11 4a4 4 0 0 1 .6-8 6 6 0 0 1 10.8-2.4A5 5 0 0 1 8.4-3 3.6 3.6 0 0 1 9 4z" fill={color} />
    <path d="M-11 4a4 4 0 0 1-3-2.6Q-4 3.4 11.6 1A3.4 3.4 0 0 1 9 4z" fill={INK} opacity=".07" />
  </g>
)
export const Clouds = ({ at, color = '#fff' }: { at: Spot[]; color?: string }) =>
  at.map(([x, y, size], i) => <Cloud key={i} x={x} y={y} size={size} color={color} />)

/** Le stelle: le più grandi a quattro punte. */
export const Stars = ({ at, color = '#fff' }: { at: Spot[]; color?: string }) => (
  <g fill={color}>
    {at.map(([x, y, size = 0], i) =>
      size ? (
        <path key={i} d="M0-2.6Q.3-.3 2.6 0 .3.3 0 2.6-.3.3-2.6 0-.3-.3 0-2.6z" transform={`translate(${x} ${y}) scale(${size})`} />
      ) : (
        <circle key={i} cx={x} cy={y} r=".45" opacity=".75" />
      ),
    )}
  </g>
)
export const NIGHT_SKY: Spot[] = [
  [8, 30, 0.8],
  [20, 43],
  [31, 28],
  [90, 58, 0.7],
  [70, 27, 0.6],
  [95, 34],
  [6, 62],
  [15, 79, 0.6],
  [81, 74],
  [93, 88],
  [27, 60],
]
export const Moon = ({ x, y, r = 7 }: { x: number; y: number; r?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${r / 7})`}>
    <circle r="12" fill="#ffe9a3" opacity=".12" />
    <circle r="9.4" fill="#ffe9a3" opacity=".16" />
    <circle r="7" fill="#ffe9a3" />
    <g fill="#e8c86f" opacity=".75">
      <circle cx="-2.4" cy="-2" r="1.5" />
      <circle cx="2.6" cy="1.4" r="1.9" />
      <circle cx="-1.4" cy="3.4" r=".9" />
    </g>
  </g>
)
export const Sun = ({ x, y, r = 7 }: { x: number; y: number; r?: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r={r * 2} fill={YELLOW} opacity=".14" />
    <circle r={r * 1.45} fill={YELLOW} opacity=".22" />
    <circle r={r} fill="#ffe27a" />
  </g>
)

// ---------------------------------------------------------------- La fiera

type TentProps = { x: number; base: number; w: number; h: number; color: string; flag?: string }
/** Una tenda a strisce: il tetto che scende morbido, la balza a festoni, l'ingresso scuro e la bandierina. */
export function Tent({ x, base, w, h, color, flag = YELLOW }: TentProps) {
  const [light, line, dark] = [mix(color, '#fff', 20), mix(color, INK, 26), mix(color, INK, 44)]
  const top = base - h
  const eave = top + h * 0.56
  const strips = 6
  const edge = (i: number) => x - w / 2 + (i * w) / strips
  const wall = (i: number) => x - w * 0.43 + (i * w * 0.86) / strips
  // Il tetto è incavato: a metà strada sta più vicino al palo.
  const bend = (i: number) => `${x + (edge(i) - x) * 0.34} ${top + (eave - top) * 0.62}`
  const each = Array.from({ length: strips }, (_, i) => i)
  return (
    <g stroke={line} strokeWidth=".6" strokeLinejoin="round">
      {each.map((i) => (
        <path key={i} d={`M${wall(i)} ${eave}H${wall(i + 1)}V${base + 2}H${wall(i)}z`} fill={i % 2 ? color : light} strokeWidth=".3" />
      ))}
      <path
        d={`M${x - w * 0.11} ${base + 2}V${eave + h * 0.16}Q${x} ${eave + h * 0.04} ${x + w * 0.11} ${eave + h * 0.16}V${base + 2}z`}
        fill={dark}
      />
      <path
        d={`M${x - w * 0.11} ${base + 2}V${eave + h * 0.16}Q${x - w * 0.05} ${eave + h * 0.1} ${x} ${eave + h * 0.09}Q${x - w * 0.02} ${base - h * 0.1} ${x - w * 0.11} ${base + 2}z`}
        fill={light}
      />
      {each.map((i) => (
        <path
          key={i}
          d={`M${x} ${top}Q${bend(i)} ${edge(i)} ${eave}H${edge(i + 1)}Q${bend(i + 1)} ${x} ${top}z`}
          fill={i % 2 ? light : color}
          strokeWidth=".3"
        />
      ))}
      <path d={`M${x} ${top}Q${bend(0)} ${edge(0)} ${eave}M${x} ${top}Q${bend(strips)} ${edge(strips)} ${eave}`} fill="none" />
      {each.map((i) => (
        <path key={i} d={`M${edge(i)} ${eave}a${w / strips / 2} ${h * 0.075} 0 0 0 ${w / strips} 0z`} fill={i % 2 ? color : light} />
      ))}
      <path d={`M${x} ${top}v${-h * 0.17}`} strokeWidth=".8" />
      <path
        d={`M${x} ${top - h * 0.17}q${h * 0.1}-1 ${h * 0.2} ${h * 0.05}q${-h * 0.08} 0 ${-h * 0.2} ${h * 0.05}z`}
        fill={mix(flag, color, 30)}
      />
    </g>
  )
}

export const Tree = ({ x, base, size = 1, color }: { x: number; base: number; size?: number; color: string }) => (
  <g
    transform={`translate(${x} ${base}) scale(${size})`}
    stroke={mix(color, INK, 30)}
    strokeWidth=".7"
    strokeLinejoin="round"
    strokeLinecap="round"
  >
    <path d="M-1.8.6Q-.8-3-1-9h2Q.8-3 1.8.6z" fill={mix('#8a5a34', color, 40)} />
    <path d="M-8-9a5 5 0 0 1 1-8 7 7 0 0 1 13-2 5.4 5.4 0 0 1 3 9.6 5 5 0 0 1-6 2.4 6 6 0 0 1-7 .2A4 4 0 0 1-8-9z" fill={color} />
    <path d="M-6.6-8.4Q2-6 10-13.4 10.6-10 7.6-7.6 5-6 3-7A6 6 0 0 1-4-6.8Q-6-6.8-6.6-8.4z" fill={INK} opacity=".14" stroke="none" />
    <path d="M-4.6-17.4q2-4 6-4M-6.4-13.6l-.4 1.4" fill="none" stroke="#fff" opacity=".4" strokeWidth="1.1" />
  </g>
)
export const Bush = ({
  x,
  base,
  size = 1,
  color,
  berries,
}: {
  x: number
  base: number
  size?: number
  color: string
  berries?: string
}) => (
  <g transform={`translate(${x} ${base}) scale(${size})`} stroke={mix(color, INK, 34)} strokeWidth=".8" strokeLinejoin="round">
    <path d="M-12 1a4.6 4.6 0 0 1 .8-7.6A5.6 5.6 0 0 1-2-9.8 6 6 0 0 1 8-7.6 4.6 4.6 0 0 1 12 1z" fill={color} />
    <path d="M-12 1a4.6 4.6 0 0 1-1.6-4Q-2 1.4 14-3a4.6 4.6 0 0 1-2 4z" fill={INK} opacity=".13" stroke="none" />
    <path d="M-8.6-6q1.4-2 3.4-1.8M1-9q2-1.4 4 0" fill="none" stroke="#fff" strokeLinecap="round" opacity=".4" />
    {berries && (
      <g fill={berries} strokeWidth=".5">
        <circle cx="-6" cy="-3" r="1.2" />
        <circle cx="1" cy="-5.4" r="1.2" />
        <circle cx="7" cy="-3" r="1.2" />
      </g>
    )}
  </g>
)
/** La ruota panoramica, lontana. */
const Wheel = ({ x, y, r, color }: { x: number; y: number; r: number; color: string }) => (
  <g transform={`translate(${x} ${y})`} fill="none" stroke={mix(color, '#fff', 14)} strokeWidth=".7" opacity=".85">
    <path d={`M0 0L${-r * 0.55} ${r * 1.7}M0 0L${r * 0.55} ${r * 1.7}`} strokeWidth="1.1" />
    <circle r={r} />
    <circle r={r * 0.62} />
    {Array.from({ length: 8 }, (_, i) => {
      const a = (i * Math.PI) / 4 + 0.2
      const [cx, cy] = [Math.cos(a) * r, Math.sin(a) * r]
      return (
        <g key={i}>
          <path d={`M0 0L${cx} ${cy}`} strokeWidth=".45" />
          <rect x={cx - 1.5} y={cy} width="3" height="2.4" rx=".8" fill={mix(FLAGS[i % FLAGS.length]!, color, 45)} stroke="none" />
        </g>
      )
    })}
    <circle r="1.3" fill={mix(color, '#fff', 30)} stroke="none" />
  </g>
)

/** Il prato (o la terra) in fondo, con un filo di luce sul bordo, i ciuffi, i sassolini e i fiorellini. */
export function Ground({ high, floor, color, flowers = true }: { high: number; floor: number; color: string; flowers?: boolean }) {
  const top = high - floor
  // Dove poggia una cosa: il bordo è appena curvo.
  const at = (x: number, down: number): [number, number] => [x, top - (x * (100 - x)) / 1_000 + down * floor]
  return (
    <>
      <path d={`M0 ${top}q50-5 100 0V${high + 2}H0z`} fill={color} />
      <path d={`M0 ${top + 0.9}q50-5 100 0`} fill="none" stroke="#fff" strokeWidth="1.2" opacity=".2" />
      <path
        d={`M0 ${top + floor * 0.55}Q30 ${top + floor * 0.3} 62 ${top + floor * 0.6}T100 ${top + floor * 0.5}V${high + 2}H0z`}
        fill={INK}
        opacity=".07"
      />
      <g fill="none" stroke={mix(color, INK, 24)} strokeWidth=".8" strokeLinecap="round">
        {(
          [
            [9, 0.22],
            [27, 0.5],
            [38, 0.16],
            [55, 0.7],
            [68, 0.24],
            [83, 0.55],
            [94, 0.2],
            [14, 0.8],
          ] as const
        ).map(([x, down]) => {
          const [a, b] = at(x, down)
          return <path key={x} d={`M${a - 1.6} ${b - 1.6}l.9 1.8L${a} ${b - 2.4}l.7 2.6 1.1-1.8`} />
        })}
      </g>
      {flowers &&
        (
          [
            [19, 0.34, 0],
            [47, 0.4, 4],
            [76, 0.36, 3],
            [90, 0.74, 0],
            [6, 0.6, 4],
          ] as const
        ).map(([x, down, tint]) => {
          const [a, b] = at(x, down)
          return (
            <g key={x} transform={`translate(${a} ${b})`} fill={mix(FLAGS[tint]!, color, 18)}>
              {[0, 90, 180, 270].map((turn) => (
                <circle key={turn} cy="-.9" r=".75" transform={`rotate(${turn})`} />
              ))}
              <circle r=".55" fill="#fff" />
            </g>
          )
        })}
    </>
  )
}

type FairProps = {
  high: number
  /** La tinta di tutto quello che sta lontano. */
  tents: string
  ground: string
  /** Quanto è alto il terreno. */
  floor?: number
  flowers?: boolean
  /** false: niente bandierine e lampadine in alto. */
  lights?: boolean
  children?: ReactNode
}
/** Lo sfondo di tanti giochi: bandierine e lampadine in alto, e in fondo la ruota, le tende a strisce, gli alberi e il prato. */
export const Fair = memo(function Fair({ high, tents, ground, floor = 24, flowers, lights = true, children }: FairProps) {
  const glow = `glow${idOf(useId())}`
  const y = high - floor
  const leaf = mix(tents, ground, 45)
  return (
    <>
      <defs>
        <linearGradient id={glow} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={INK} stopOpacity=".12" />
          <stop offset=".5" stopColor={INK} stopOpacity="0" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#fff" stopOpacity=".26" />
        </linearGradient>
      </defs>
      <rect width="100" height={y} fill={`url(#${glow})`} />
      {children}
      {lights && <Bunting />}
      <Wheel x={36} y={y - 26} r={15} color={tents} />
      <path
        d={`M0 ${y + 2}V${y - 9}Q14 ${y - 15} 28 ${y - 8}T58 ${y - 10} 100 ${y - 8}V${y + 2}z`}
        fill={mix(tents, '#fff', 10)}
        opacity=".6"
      />
      <Tree x={33} base={y} size={0.72} color={leaf} />
      <Tent x={48} base={y} w={23} h={21} color={tents} flag={MINT} />
      <Tree x={64} base={y} size={0.85} color={leaf} />
      <Tent x={11} base={y} w={36} h={31} color={tents} flag={CORAL} />
      <Tent x={85} base={y} w={40} h={35} color={tents} />
      <Bush x={29} base={y + 0.6} size={0.55} color={leaf} />
      <Ground high={high} floor={floor} color={ground} flowers={flowers} />
    </>
  )
})

/** Lo steccato bianco, da un bordo all'altro. */
export const Fence = ({ y, color = '#fff4e0' }: { y: number; color?: string }) => (
  <g fill={color} stroke={mix(color, INK, 40)} strokeWidth=".6" strokeLinejoin="round">
    <path d={`M-2 ${y - 8}h104v2H-2zM-2 ${y - 3.6}h104v2H-2z`} />
    {Array.from({ length: 13 }, (_, i) => (
      <path key={i} d={`M${1 + i * 8} ${y}v-10l2-2.4 2 2.4v10z`} />
    ))}
  </g>
)

// ---------------------------------------------------------------- Il circo

/** Il telone visto da dentro: gli spicchi che si aprono dall'alto. */
export function BigTop({ high, color }: { high: number; color: string }) {
  const other = mix(color, '#fff', 9)
  const n = 12
  const at = (i: number) => -110 + (i * 320) / n
  return (
    <>
      {Array.from({ length: n }, (_, i) => (i % 2 ? null : <path key={i} d={`M50-34L${at(i)} ${high}H${at(i + 1)}z`} fill={other} />))}
      <circle cx="50" cy={high * 0.42} r="58" fill="#fff" opacity=".05" />
      <circle cx="50" cy={high * 0.42} r="42" fill="#fff" opacity=".07" />
    </>
  )
}
/** I due teli del sipario ai lati, raccolti con il cordone. */
export const Curtains = ({ high, color, wide = 13 }: { high: number; color: string; wide?: number }) => {
  const [line, dark] = [mix(color, INK, 45), mix(color, INK, 20)]
  const knot = high * 0.5
  const w = wide
  return [0, 1].map((side) => (
    <g
      key={side}
      transform={side ? 'translate(100 0) scale(-1 1)' : undefined}
      stroke={line}
      strokeWidth=".8"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <path d={`M-2-2H${w}Q${w + 1} ${knot * 0.7} ${w * 0.42} ${knot}Q${w * 0.9} ${knot + 14} ${w * 0.86} ${high + 2}H-2z`} fill={color} />
      <path
        d={`M${w * 0.7}-2Q${w * 0.76} ${knot * 0.66} ${w * 0.26} ${knot - 2}Q${w * 0.3} ${knot * 0.6} ${w * 0.42}-2zM${w * 0.16} ${knot + 4}Q${w * 0.44} ${knot + 20} ${w * 0.44} ${high + 2}H${w * 0.2}z`}
        fill={dark}
        stroke="none"
      />
      <path
        d={`M${w * 0.24}-2Q${w * 0.24} ${knot * 0.6} ${w * 0.08} ${knot - 3}M${w * 0.3} ${knot + 5}Q${w * 0.66} ${knot + 22} ${w * 0.64} ${high}`}
        fill="none"
      />
      <path
        d={`M-2 ${knot - 2.4}Q${w * 0.3} ${knot - 1} ${w * 0.56} ${knot - 3}v5Q${w * 0.3} ${knot + 4} -2 ${knot + 2.8}z`}
        fill={YELLOW}
      />
      <path d={`M${w * 0.5} ${knot + 1}l1.6 7h-3.4z`} fill={YELLOW} />
    </g>
  ))
}
/** Il pubblico in penombra: file di teste con gli occhi. */
export function Crowd({ y, rows = 2, color, size = 4.4 }: { y: number; rows?: number; color: string; size?: number }) {
  return Array.from({ length: rows }, (_, row) => {
    const many = Math.ceil(104 / (size * 2.2)) + 1
    const tone = mix(color, INK, 24 - row * 12)
    return (
      <g key={row}>
        {Array.from({ length: many }, (_, i) => {
          const x = (i + (row % 2 ? 0 : 0.5)) * size * 2.2 - size
          const up = ((i * 7 + row * 3) % 5) * 0.35
          return (
            <g key={i} transform={`translate(${x} ${y + row * size * 1.5 - up})`}>
              <path
                d={`M${-size} ${size * 2.4}V0a${size} ${size} 0 0 1 ${size * 2} 0V${size * 2.4}z`}
                fill={mix(tone, FLAGS[(i * 3 + row) % 5]!, 16)}
              />
              <circle cx={-size * 0.34} cy={-size * 0.05} r={size * 0.13} fill={INK} opacity=".55" />
              <circle cx={size * 0.34} cy={-size * 0.05} r={size * 0.13} fill={INK} opacity=".55" />
            </g>
          )
        })}
      </g>
    )
  })
}
/** Il palco di assi, in fondo. */
export function Planks({ high, floor, color }: { high: number; floor: number; color: string }) {
  const [y, line] = [high - floor, mix(color, INK, 34)]
  return (
    <>
      <rect x="-1" y={y} width="102" height={floor + 2} fill={color} />
      <g stroke={line} strokeWidth=".6" fill="none">
        {Array.from({ length: 9 }, (_, i) => (
          <path key={i} d={`M${50 + (i - 4) * 9} ${y}L${50 + (i - 4) * 15} ${high + 2}`} />
        ))}
      </g>
      <rect x="-1" y={y} width="102" height="2.6" fill={mix(color, '#fff', 22)} stroke={line} strokeWidth=".6" />
    </>
  )
}

/** Una fila di lampadine accese intorno a un punto. */
export const Bulbs = ({ r, n, size = 1.5 }: { r: number; n: number; size?: number }) =>
  Array.from({ length: n }, (_, i) => {
    const a = (i * 2 * Math.PI) / n
    return (
      <g key={i} transform={`translate(${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)})`}>
        <circle r={size * 1.9} fill={YELLOW} opacity=".25" />
        <circle r={size} fill="#fff1b8" stroke={INK} strokeWidth=".5" />
      </g>
    )
  })

// ---------------------------------------------------------------- Il cavalletto

/**
 * Il cavalletto con il foglio, per i giochi che disegnano in un quadrato (lato: size). Le gambe escono sotto e la pinza
 * sopra. Sul foglio niente quadretti né tacche: farebbero da righello.
 */
export function Easel({ size, children }: { size: number; children?: ReactNode }) {
  return (
    <>
      <g transform={`scale(${size / 100})`} stroke={INK} strokeWidth="1.1" strokeLinejoin="round">
        <path d="M20 98L8 160h7L29 98zM80 98L92 160h-7L71 98z" fill="#a5633a" />
        <path d="M47-9h6V0h-6z" fill="#a5633a" />
        <rect x="-1.6" y="-1.6" width="103.2" height="103.2" rx="4.6" fill="#c98b52" />
        <path d="M1 .4H99M1 99.9H99" stroke="#e8b57c" strokeWidth=".7" strokeLinecap="round" />
        <rect x="1.6" y="1.6" width="96.8" height="96.8" rx="2.6" fill="#fffaf0" />
        <path d="M2.2 90Q50 97 97.8 90V95.8a2 2 0 0 1-2 2H4.2a2 2 0 0 1-2-2z" fill="#f3e2c4" stroke="none" opacity=".7" />
        <path d="M-2.4 100.4H102.4v5.4H-2.4z" fill="#a5633a" />
        <path d="M-1 101.8H101" stroke="#c98b52" strokeWidth=".8" />
        <g strokeWidth=".8">
          <path d="M8 100.4v-2.6h13l3 1.3-3 1.3z" fill={CORAL} />
          <path d="M86 100.4v-2.6H73l-3 1.3 3 1.3z" fill="#3d8bff" />
        </g>
        <path d="M38-3.4h24l-3 7.4H41z" fill={YELLOW} />
        <circle cx="50" cy="0" r="1.3" fill="#fff" />
      </g>
      {children}
    </>
  )
}
