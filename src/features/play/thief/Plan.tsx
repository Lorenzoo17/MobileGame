import { guardAt, HALF, placeOf, ROWS, SPOTS, spotAt, type Pose, type ThiefLevel } from '../../../../shared/thief.ts'
import { ALERT, beamOf, HEDGE, INK, NIGHT, OPEN, SWEETS, TILES, TORCH } from './look.ts'

/*
 * La fiera di notte disegnata in piano, sempre di sbieco: per lo schemino delle regole, il riepilogo e il confronto,
 * dove una scena 3D peserebbe troppo. Un'unità è il lato di una casella e le y crescono verso il basso.
 */

const H = Math.SQRT1_2
const FLAT = 0.84
const px = (x: number, y: number) => (x - y) * H
const py = (x: number, y: number) => -(x + y) * H * FLAT
const points = (list: (readonly [number, number])[]) => list.map(([x, y]) => `${px(x, y).toFixed(3)},${py(x, y).toFixed(3)}`).join(' ')
/** Il rombo di una casella, più o meno grande. */
const diamond = (x: number, y: number, r = 0.5) => points([[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]]) // prettier-ignore
const line = { stroke: INK, strokeWidth: 0.07, strokeLinejoin: 'round' } as const

/** Una cassa o una bancarella: il coperchio e i due fianchi che si vedono. */
function Block({ x, y, stall }: { x: number; y: number; stall: boolean }) {
  const r = 0.44
  const up = 0.5
  const at = (dx: number, dy: number, high: number) => `${px(x + dx, y + dy).toFixed(3)},${(py(x + dx, y + dy) - high).toFixed(3)}`
  const [top, left, right] = stall ? ['#ff8270', '#fff4e0', '#e3d3bd'] : ['#e8b06c', '#c98a4b', '#a5683a']
  return (
    <g {...line}>
      <polygon points={[at(-r, r, 0), at(-r, -r, 0), at(-r, -r, up), at(-r, r, up)].join(' ')} fill={left} />
      <polygon points={[at(-r, -r, 0), at(r, -r, 0), at(r, -r, up), at(-r, -r, up)].join(' ')} fill={right} />
      <polygon points={[at(-r, -r, up), at(r, -r, up), at(r, r, up), at(-r, r, up)].join(' ')} fill={top} />
    </g>
  )
}

const Watchman = ({ pose }: { pose: Pose }) => {
  const [x, y] = [px(pose.x, pose.y), py(pose.x, pose.y)]
  return (
    <g {...line}>
      <rect x={x - 0.27} y={y - 0.5} width={0.54} height={0.6} rx={0.2} fill="#2f6fd6" />
      <circle cx={x} cy={y - 0.66} r={0.26} fill="#ffd9b0" />
      <path d={`M${x - 0.3} ${y - 0.74}a.3 .26 0 0 1 .6 0z`} fill="#1f4fa8" />
    </g>
  )
}
const Thief = ({ x, y, color, sack }: { x: number; y: number; color: string; sack: boolean }) => (
  <g transform={`translate(${px(x, y)} ${py(x, y)})`} {...line}>
    {sack && <circle cx={-0.32} cy={-0.3} r={0.24} fill="#c98a4b" />}
    <circle cy={-0.32} r={0.36} fill={color} />
    <rect x={-0.35} y={-0.52} width={0.7} height={0.24} rx={0.1} fill={INK} />
    {[-0.14, 0.14].map((dx) => (
      <circle key={dx} cx={dx} cy={-0.4} r={0.075} fill="#ffffff" stroke="none" />
    ))}
  </g>
)

type Props = {
  level: ThiefLevel
  label: string
  /** Quale pezzo si vede: da sinistra, dall'alto, largo e alto. Se manca, tutta la mappa. */
  view?: readonly [number, number, number, number]
  /** Le caramelle già prese. */
  bag?: number[]
  /** Il ladro (o dove è arrivato) e la strada fatta. */
  me?: { x: number; y: number } | null
  trail?: (readonly [number, number])[]
  color?: string
  /** Quanti scatti sono passati, per sapere dove sono i guardiani; e chi ti ha preso. */
  ticks?: number
  caught?: number | null
}
const EDGE = 0.9
const FULL = [-HALF * H - EDGE, -(ROWS - 1) * H * FLAT - 1.3, 2 * (HALF * H + EDGE), (ROWS - 1) * H * FLAT + 2.2] as const

export function Plan({ level, label, view = FULL, bag = [], me = null, trail = [], color = '#ffd43b', ticks = 0, caught = null }: Props) {
  const poses = level.guards.map((guard) => guardAt(guard, ticks))
  const exit = SPOTS[level.exit]!
  // Chi sta più in fondo si disegna prima.
  const things = [
    ...level.walls.map(([spot, kind]) => ({ ...SPOTS[spot]!, el: <Block x={SPOTS[spot]!.x} y={SPOTS[spot]!.y} stall={kind === 1} /> })),
    ...poses.map((pose) => ({ ...pose, el: <Watchman pose={pose} /> })),
    ...(me ? [{ ...me, el: <Thief x={me.x} y={me.y} color={color} sack={bag.length > 0} /> }] : []),
  ].sort((a, b) => b.x + b.y - (a.x + a.y))
  return (
    <svg viewBox={view.join(' ')} role="img" aria-label={label} style={{ background: NIGHT }}>
      {SPOTS.map(({ x, y, v }, i) => (
        <polygon key={i} points={diamond(x, y)} fill={TILES[v % 2]} />
      ))}
      {Array.from({ length: ROWS }, (_, v) => v)
        .filter((v) => v % 2 === 1)
        .flatMap((v) => [-5, 5].map((u) => <circle key={`${u},${v}`} cx={u * H} cy={-v * H * FLAT} r={0.36} fill={HEDGE} />))}
      <polygon points={diamond(exit.x, exit.y, 0.46)} fill={bag.length ? OPEN : '#8a7be0'} stroke="#ffffff" strokeWidth={0.08} />
      {poses.map((pose, i) => (
        <polygon
          key={i}
          points={points([[pose.x, pose.y], ...beamOf(level, pose)])}
          fill={i === caught ? ALERT : TORCH}
          opacity={i === caught ? 0.8 : 0.68}
        />
      ))}
      {trail.length > 1 && (
        <>
          <polyline points={points(trail)} fill="none" stroke={INK} strokeWidth={0.3} strokeLinecap="round" strokeLinejoin="round" />
          <polyline points={points(trail)} fill="none" stroke={color} strokeWidth={0.16} strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {level.candies.map(({ spot, coins }, i) => {
        const { x, y } = SPOTS[spot]!
        return (
          !bag.includes(i) && (
            <circle
              key={spot}
              cx={px(x, y)}
              cy={py(x, y) - 0.16}
              r={0.27}
              fill={SWEETS[coins]?.color ?? '#ffd43b'}
              {...line}
              strokeWidth={0.09}
            />
          )
        )
      })}
      {things.map(({ el }, i) => (
        <g key={i}>{el}</g>
      ))}
    </svg>
  )
}

// ---------------------------------------------------------------- Le tre scenette dello schemino

const at = (u: number, v: number) => spotAt((v + u) / 2, (v - u) / 2)
const bare: ThiefLevel = { start: at(0, 0), exit: at(1, 15), walls: [], candies: [], guards: [], range: 3.1, wide: 0.87, limit: 100 }
const place = (u: number, v: number) => placeOf({ from: at(u, v), to: at(u, v), done: 0, long: 0 })
const spots = (...list: [number, number][]) => list.map(([u, v]) => [place(u, v).x, place(u, v).y] as const)
export const LESSONS = [
  {
    text: 'Tocca dove andare',
    level: { ...bare, candies: [{ spot: at(1, 9), coins: 20 }], walls: [[at(2, 6), 0]] } as ThiefLevel,
    me: place(-1, 5),
    trail: spots([-1, 5], [-1, 7], [1, 9]),
    bag: [],
  },
  {
    text: 'Dietro le casse non ti vedono',
    level: { ...bare, walls: [[at(0, 8), 0]], guards: [{ path: [at(0, 10)], pace: 16, phase: 0, looks: [40] }] } as ThiefLevel,
    me: place(0, 6),
    trail: [],
    bag: [],
  },
  {
    text: 'Esci con il sacco',
    level: { ...bare, exit: at(1, 9), candies: [{ spot: at(-1, 5), coins: 20 }], walls: [[at(-2, 8), 0]] } as ThiefLevel,
    me: place(0, 6),
    trail: spots([0, 6], [1, 9]),
    bag: [0],
  },
]
/** Il pezzo di mappa delle scenette. */
export const LESSON_VIEW = [-2.35, -7.1, 4.7, 4.7] as const
