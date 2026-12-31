import { useMemo, useRef, useState } from 'react'
import { AIR, clears, lift, passesOf, playRope, ropeRules, type RopeData, type RopeMove } from '../../../../shared/quick/rope.ts'
import { play } from '../../../audio/engine.ts'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { Buddy } from '../fair/Buddy.tsx'
import {
  Count,
  Fair,
  Finger,
  INK,
  makeQuick,
  Scene,
  setAt,
  Stage,
  useKeys,
  useTicks,
  YELLOW,
  type QuickLastProps,
  type QuickPlayProps,
} from './Quick.tsx'
import { Clouds, Sun } from './decor.tsx'

/** Quanto salta, quanto è grande, e quanto è alta la corda sopra la testa. */
const [JUMP, SIZE, ARC] = [17, 25, 58]
/** Quanto sta in alto il terreno dove si salta: sui telefoni alti di più. */
const footOf = (high: number) => Math.max(36, high * 0.27)
/** Da quanto prima di toccare terra un tocco vale già per il salto dopo. */
const EARLY_TICKS = 9

/** La corda a una parte del giro: 0 e 1 sotto i piedi, a metà sopra la testa. Tutto è contato da terra. */
function ropeAt(turn: number) {
  const up = (1 - Math.cos(turn * 2 * Math.PI)) / 2
  // Quando torna giù passa davanti: si vede più grossa e un po' più in basso.
  const near = -Math.sin(turn * 2 * Math.PI)
  // Il punto di mezzo della curva sta a metà fra le mani (alte 24) e il punto di controllo.
  const middle = 1.5 - up * ARC + near * 3
  return { d: `M10-24Q50 ${2 * middle + 24} 90-24`, width: 2.6 + near * 0.9, front: turn > 0.5 }
}
const Rope = ({ turn }: { turn: number }) => {
  const { d, width } = ropeAt(turn)
  return (
    <g fill="none" strokeLinecap="round">
      <path d={d} stroke={INK} strokeWidth={width + 1.6} />
      <path d={d} stroke={YELLOW} strokeWidth={width} />
    </g>
  )
}
/** Chi fa girare la corda. */
const Friends = () =>
  [-1, 1].map((s) => (
    <g key={s} transform={`translate(${50 + s * 43} 0)`}>
      <ellipse cy="1.5" rx="8" ry="2" fill={INK} opacity=".25" />
      <g transform="translate(0 -10)">
        <Buddy color={s < 0 ? '#c6ee52' : '#ffa63d'} shape={s < 0 ? 'quadro' : 'fiore'} size={17} edge={0.8} />
      </g>
      <circle cx={-s * 3} cy="-24" r="2.6" fill="#fff4e0" stroke={INK} strokeWidth="1" />
      <path d={`M${s * 3}-17L${-s * 2}-22.6`} stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
    </g>
  ))
const Legs = () => (
  <>
    <path d="M-5-4V-1M5-4V-1" stroke={INK} strokeWidth="3" strokeLinecap="round" />
    <path d="M-8.4 1q0-3 3-3h2.6V1zM8.4 1q0-3-3-3H2.8V1z" fill="#ff5a5f" stroke={INK} strokeWidth="1" strokeLinejoin="round" />
  </>
)

function Play({ data, color, shape, save, finish, error }: QuickPlayProps<RopeData, RopeMove>) {
  const passes = useMemo(() => passesOf(data), [data])
  const run = useRef({ tick: 0, n: 0, jumps: [] as number[], from: -Infinity, wish: false, over: false })
  const [count, setCount] = useState(0)
  const [over, setOver] = useState(false)
  const body = useRef<SVGGElement>(null)
  const shade = useRef<SVGGElement>(null)
  const behind = useRef<SVGGElement>(null)
  const front = useRef<SVGGElement>(null)

  const tap = () => {
    const r = run.current
    if (r.over) return
    if (r.tick - r.from >= AIR || r.from + AIR - r.tick <= EARLY_TICKS) r.wish = true
  }
  useKeys({ ' ': tap })
  useTicks(
    () => {
      const r = run.current
      if (r.over) return false
      if (r.wish && r.tick - r.from >= AIR) {
        r.wish = false
        r.jumps.push(r.jumps.length ? r.tick - r.from : r.tick)
        r.from = r.tick
        save({ jumps: [...r.jumps] })
        play('quick.jump')
      }
      r.tick++
      if (r.tick === passes[r.n]! - 7) play('quick.whip')
      if (r.tick === passes[r.n]) {
        if (clears(r.n, r.tick - r.from)) {
          r.n++
          setCount(r.n)
          if (r.n % 10 === 0) play('game.mark', { n: r.n / 10 - 1 })
        }
        if (r.tick === passes[r.n] || r.n === passes.length) {
          r.over = true
          setOver(true)
          play(r.n === passes.length ? 'game.win' : 'quick.trip')
          if (r.n < passes.length) play('game.over', { after: 400 })
          finish({ jumps: [...r.jumps] })
        }
      }
      return !r.over
    },
    (part) => {
      const r = run.current
      const now = r.tick - 1 + part
      const start = r.n ? passes[r.n - 1]! : passes[0]! - 90
      const turn = r.over ? 0.97 : now < start ? 0 : (now - start) / (passes[Math.min(r.n, passes.length - 1)]! - start)
      const rope = ropeAt(Math.min(1, turn))
      const [show, hide] = rope.front ? [front, behind] : [behind, front]
      hide.current?.setAttribute('visibility', 'hidden')
      show.current?.setAttribute('visibility', 'visible')
      show.current?.querySelectorAll('path').forEach((path, i) => {
        path.setAttribute('d', rope.d)
        path.setAttribute('stroke-width', String(rope.width + (i ? 0 : 1.6)))
      })
      const up = r.over ? 0 : lift(now - r.from)
      // Un attimo prima di staccarsi e appena atterrato si schiaccia un po'.
      const flat = up > 0 ? 1 + up * 0.06 : 0.97
      setAt(body.current, `translate(50 ${-up * JUMP}) rotate(${r.over ? 24 : 0}) scale(${2 - flat} ${flat})`)
      setAt(shade.current, `translate(50 1.5) scale(${1 - up * 0.35})`)
    },
  )
  return (
    <Stage
      sky="#ffa63d"
      sign={
        <>
          <Count>{count}</Count> {count === 1 ? 'salto' : 'salti'}
        </>
      }
      hint={count < 2 ? 'Tocca quando la corda è vicina ai piedi' : null}
      over={over ? 'Inciampo!' : null}
      error={error}
      onPointerDown={tap}
    >
      <Scene
        label={`${count} salti con la corda`}
        back={(high) => (
          <Fair high={high} tents="#f08c2e" ground="#a0562f" floor={footOf(high) + 18}>
            <Sun x={82} y={38} />
            <Clouds
              color="#ffd9a0"
              at={[
                [14, 36, 0.9],
                [60, 52, 0.7],
                [97, 62, 0.8],
              ]}
            />
          </Fair>
        )}
      >
        {(high) => (
          <>
            <g transform={`translate(0 ${high - footOf(high)})`}>
              <g ref={behind}>
                <Rope turn={0} />
              </g>
              <Friends />
              <g ref={shade}>
                <ellipse rx="11" ry="2.4" fill={INK} opacity=".3" />
              </g>
              <g ref={body}>
                <Legs />
                <g transform={`translate(0 ${-4 - SIZE / 2})`}>
                  <Buddy color={color} shape={shape} size={SIZE} />
                </g>
              </g>
              <g ref={front} visibility="hidden">
                <Rope turn={0.9} />
              </g>
            </g>
          </>
        )}
      </Scene>
    </Stage>
  )
}

const Pose = ({ up, turn, color, shape, tilt = 0 }: { up: number; turn: number; color: string; shape: AvatarShape; tilt?: number }) => (
  <>
    {!ropeAt(turn).front && <Rope turn={turn} />}
    <Friends />
    <ellipse cx="50" cy="1.5" rx={11 - up * 4} ry="2.4" fill={INK} opacity=".3" />
    <g transform={`translate(50 ${-up * JUMP}) rotate(${tilt})`}>
      <Legs />
      <g transform={`translate(0 ${-4 - SIZE / 2})`}>
        <Buddy color={color} shape={shape} size={SIZE} />
      </g>
    </g>
    {ropeAt(turn).front && <Rope turn={turn} />}
  </>
)
/** L'inciampo. */
const Last = ({ color, shape }: QuickLastProps<RopeData, RopeMove>) => (
  <svg viewBox="0 0 100 62" style={{ background: '#ffa63d' }}>
    <rect x="-100" y="46" width="300" height="200" fill="#8f4a2b" />
    <g transform="translate(0 52)">
      <Pose up={0} turn={0.97} color={color} shape={shape} tilt={24} />
    </g>
  </svg>
)
const Shot = ({ up, turn, tilt, children }: { up: number; turn: number; tilt?: number; children?: React.ReactNode }) => (
  <>
    <rect width="100" height="100" fill="#ffa63d" />
    <rect y="72" width="100" height="28" fill="#8f4a2b" />
    <g transform="translate(0 80)">
      <Pose up={up} turn={turn} tilt={tilt} color="#ff8270" shape="tondo" />
    </g>
    {children}
  </>
)
export const ropeClient = makeQuick({
  id: 'corda',
  rules: ropeRules,
  Play,
  Last,
  title: 'L’inciampo',
  detail(data, move) {
    const { score, off } = playRope(data, move)!
    // Al centro del salto è 100%, sul bordo zero.
    return score ? `precisione dei salti ${Math.round(100 - (100 * off) / score / (AIR / 2))}%` : 'inciampo al primo giro'
  },
  guide: [
    { text: 'La corda scende', art: <Shot up={0} turn={0.72} /> },
    {
      text: 'Tocca: salti',
      art: (
        <Shot up={1} turn={0.99}>
          <Finger x={74} y={66} size={0.75} />
        </Shot>
      ),
    },
    { text: 'Non inciampare', art: <Shot up={0} turn={0.97} tilt={24} /> },
  ],
  retry: 'Riprova con altri ritmi',
  tiebreak: 'A parità di salti vince chi li ha fatti più in tempo.',
})
