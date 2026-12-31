import { useRef, useState } from 'react'
import {
  aimStack,
  beginStack,
  dropBlock,
  heightOf,
  movingBlock,
  PAUSE,
  playStack,
  ROW,
  stackRules,
  type Block,
  type StackData,
  type StackMove,
} from '../../../../shared/quick/stack.ts'
import { play } from '../../../audio/engine.ts'
import { Count, Finger, INK, makeQuick, Scene, Stage, useKeys, useTicks, type QuickLastProps, type QuickPlayProps } from './Quick.tsx'
import { colorOf, TowerView, type Film } from './TowerView.tsx'
import { Bunting, Clouds, Fair, Stars } from './decor.tsx'
import css from './Quick.module.css'

const SKY = 'linear-gradient(#6b5bd2, #ffa6d5 75%, #ffd9a0)'

function Play({ data, save, finish, error }: QuickPlayProps<StackData, StackMove>) {
  const [w, setW] = useState(beginStack)
  const film = useRef<Film>({ moving: null })
  /** Gli scatti da quando il blocco si muove; negativi durante la pausa. */
  const run = useRef({ ticks: -45, taps: [] as number[] })
  const [neat, setNeat] = useState(0)

  useTicks(
    () => {
      if (!w.over) run.current.ticks++
      return !w.over
    },
    (part) => {
      const { ticks } = run.current
      film.current.moving = w.over || ticks < 0 ? null : movingBlock(w, Math.max(0, ticks - 1 + part))
    },
  )
  const tap = () => {
    const r = run.current
    if (w.over || r.ticks < 0) return
    r.taps.push(r.ticks)
    const next = { ...w, blocks: [...w.blocks] }
    dropBlock(next, r.ticks)
    r.ticks = -PAUSE
    film.current.moving = null
    setW(next)
    save({ taps: [...r.taps] })
    if (next.over) {
      play('quick.slice')
      play('game.over', { after: 350 })
      finish({ taps: [...r.taps] })
    } else if (next.neat) {
      setNeat(next.row)
      play('quick.neat', { n: next.row })
    } else {
      setNeat(0)
      play('quick.slice')
    }
  }
  useKeys({ ' ': tap })
  const n = heightOf(w)
  return (
    <Stage
      sky={SKY}
      sign={
        <>
          <Count>{n}</Count> {n === 1 ? 'blocco' : 'blocchi'}
        </>
      }
      hint={
        n < 2 ? 'Tocca quando è sopra la torre' : neat >= ROW ? 'Centro! Il blocco cresce' : neat > 0 ? `Centro! ${neat} di fila` : null
      }
      over={w.over ? 'Mancato!' : null}
      error={error}
      onPointerDown={tap}
    >
      <Scene
        label=""
        back={(high) => (
          <>
            <Stars
              at={[
                [9, 36, 0.8],
                [90, 30, 0.9],
                [72, 44],
                [24, 28],
                [94, 60],
                [5, 58],
              ]}
            />
            <Clouds
              color="#ffe3ef"
              at={[
                [16, high * 0.44, 1],
                [88, high * 0.34, 0.9],
                [92, high * 0.62, 1.1],
                [6, high * 0.7, 0.9],
              ]}
            />
            <Bunting />
          </>
        )}
      />
      {/* La fiera resta giù man mano che la torre sale. */}
      <div className={css.below} style={{ transform: `translateY(${Math.min(100, n * 5)}%)` }}>
        <Scene label="" back={(high) => <Fair high={high} tents="#e58fc0" ground="#8f6fd0" floor={34} lights={false} />} />
      </div>
      <div style={{ position: 'absolute', inset: 0 }} role="img" aria-label={`Una torre di ${n} blocchi`}>
        <TowerView stack={w} hue={data.hue} film={film} />
      </div>
    </Stage>
  )
}

// ---------------------------------------------------------------- La torre disegnata, per i riquadri piccoli

const [ACROSS, DOWN, TALL] = [0.29, 0.15, 7]
const point = (x: number, z: number, y: number) => `${((x - z) * ACROSS).toFixed(1)} ${((x + z) * DOWN - y).toFixed(1)}`
function Slab({ block: { x, z, w, d }, y, color, tall = TALL }: { block: Block; y: number; color: string; tall?: number }) {
  const [l, r, b, f] = [x - w / 2, x + w / 2, z - d / 2, z + d / 2]
  return (
    <g stroke={INK} strokeWidth=".9" strokeLinejoin="round">
      <path
        d={`M${point(l, f, y)}L${point(r, f, y)}L${point(r, f, y - tall)}L${point(l, f, y - tall)}z`}
        fill={`color-mix(in oklab, ${color}, ${INK} 12%)`}
      />
      <path
        d={`M${point(r, f, y)}L${point(r, b, y)}L${point(r, b, y - tall)}L${point(r, f, y - tall)}z`}
        fill={`color-mix(in oklab, ${color}, ${INK} 32%)`}
      />
      <path d={`M${point(l, b, y)}L${point(r, b, y)}L${point(r, f, y)}L${point(l, f, y)}z`} fill={color} />
    </g>
  )
}
function Drawn({ blocks, hue, moving }: { blocks: Block[]; hue: number; moving?: Block }) {
  return (
    <>
      {blocks.map((block, i) => (
        <Slab key={i} block={block} y={i * TALL} color={colorOf(hue, i)} tall={i ? TALL : 30} />
      ))}
      {moving && <Slab block={moving} y={blocks.length * TALL + 2} color={colorOf(hue, blocks.length)} />}
    </>
  )
}
function Last({ data, move }: QuickLastProps<StackData, StackMove>) {
  const { blocks } = playStack(move)!
  const high = Math.max(80, blocks.length * TALL + 45)
  return (
    <svg viewBox={`${-high * 0.6} ${26 - high} ${high * 1.2} ${high}`} style={{ background: SKY }}>
      <Drawn blocks={blocks} hue={data.hue} />
    </svg>
  )
}

const some = playStack(aimStack((n) => [0, 14, 0, -18, 0][n] ?? 0, 4))!.blocks
const top = some.at(-1)!
const Shot = ({ blocks, moving, children }: { blocks: Block[]; moving?: Block; children?: React.ReactNode }) => (
  <>
    <rect width="100" height="100" fill="#b58be0" />
    <g transform="translate(50 74)">
      <Drawn blocks={blocks} hue={20} moving={moving} />
    </g>
    {children}
  </>
)
export const stackClient = makeQuick({
  id: 'blocchi',
  rules: stackRules,
  Play,
  Last,
  title: 'Le torri',
  detail(_data, move) {
    const { blocks } = playStack(move)!
    const neat = blocks.filter((b, i) => i && b.x === blocks[i - 1]!.x && b.z === blocks[i - 1]!.z).length
    return `${neat} ${neat === 1 ? 'centro' : 'centri'}`
  },
  guide: [
    {
      text: 'Tocca al volo',
      art: (
        <Shot blocks={some.slice(0, 3)} moving={{ ...top, x: -62, z: 0, w: 86, d: 100 }}>
          <Finger x={74} y={60} size={0.8} />
        </Shot>
      ),
    },
    { text: 'Chi sporge cade', art: <Shot blocks={[...some, { ...top, x: top.x + 14, w: top.w - 28 }]} /> },
    { text: 'Centri: ricresce', art: <Shot blocks={Array.from({ length: 6 }, () => ({ x: 0, z: 0, w: 100, d: 100 }))} /> },
  ],
  retry: 'Un’altra torre',
  tiebreak: 'A parità di blocchi vince chi ha la cima più grande.',
})
