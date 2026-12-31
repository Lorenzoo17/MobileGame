import { useRef, useState } from 'react'
import {
  beginFrog,
  driftOf,
  FLIGHT,
  frogRules,
  hop,
  MAX_HOLD,
  playFrog,
  reachOf,
  RINGS,
  SETTLE,
  type FrogData,
  type FrogMove,
  type Hop,
} from '../../../../shared/quick/frog.ts'
import { play } from '../../../audio/engine.ts'
import {
  Count,
  Finger,
  INK,
  makeQuick,
  Scene,
  setAt,
  Stage,
  useHold,
  useTicks,
  YELLOW,
  type QuickLastProps,
  type QuickPlayProps,
} from './Quick.tsx'
import css from './Quick.module.css'

const WATER = '#2fa7b8'
/** Quanto sta in alto la ranocchia quando aspetta: sotto c'è la barra della carica. */
const FOOT = 32

const Leaf = ({ r }: { r: number }) => (
  <>
    <circle cy="1.8" r={r * 1.03} fill="#125e6d" opacity=".45" />
    <path
      d={`M0 0L${r * 0.26} ${r * 0.965}A${r} ${r} 0 1 0 ${-r * 0.26} ${r * 0.965}z`}
      fill="#5ecb6b"
      stroke={INK}
      strokeWidth="1"
      strokeLinejoin="round"
    />
    {/* Le nervature, che partono dal centro. */}
    <path
      d={[-140, -105, -70, -35, 0, 35, 70, 105, 140]
        .map((turn) => {
          const [x, y] = [Math.sin((turn * Math.PI) / 180) * r, -Math.cos((turn * Math.PI) / 180) * r]
          return `M${(x * 0.5).toFixed(1)} ${(y * 0.5).toFixed(1)}L${(x * 0.88).toFixed(1)} ${(y * 0.88).toFixed(1)}`
        })
        .join('')}
      stroke="#3fa752"
      strokeWidth=".9"
      strokeLinecap="round"
    />
    <path
      d={`M${-r * 0.86} ${-r * 0.24}A${r * 0.9} ${r * 0.9} 0 0 1 ${-r * 0.24} ${-r * 0.86}`}
      fill="none"
      stroke="#c9f5b6"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
    <circle r={r * RINGS[1]!} fill="#8be08a" />
    <circle r={r * RINGS[0]!} fill={YELLOW} stroke={INK} strokeWidth=".6" />
    <path
      d={`M${-r * RINGS[0]! * 0.55} ${-r * RINGS[0]! * 0.3}q.6-1 1.6-1.1`}
      fill="none"
      stroke="#fff"
      strokeWidth=".7"
      strokeLinecap="round"
    />
  </>
)
/** La ranocchia vista dall'alto, che guarda in su. */
const Froggy = ({ color, legs }: { color: string; legs?: boolean }) => (
  <g stroke={INK} strokeWidth=".9" strokeLinejoin="round" strokeLinecap="round">
    <g fill="none">
      {legs ? (
        <path d="M-3 3L-5 12M3 3L5 12M-4-3L-8-8M4-3L8-8" strokeWidth="2.6" />
      ) : (
        <path d="M-4 3Q-9 1-7 7M4 3Q9 1 7 7M-4-2L-7-4M4-2L7-4" strokeWidth="2.6" />
      )}
    </g>
    <ellipse rx="5.4" ry="6.4" fill={color} />
    {[-1, 1].map((s) => (
      <g key={s}>
        <circle cx={s * 3.2} cy="-4.8" r="2.3" fill="#fff" />
        <circle cx={s * 3.2} cy="-5.4" r="1" fill={INK} stroke="none" />
      </g>
    ))}
    <path d="M-2-.6q2 1.6 4 0" fill="none" />
  </g>
)
/** Lo stagno: qualche onda e le canne ai bordi. */
const Pond = ({ high }: { high: number }) => {
  const at = (part: number) => part * high
  return (
    <>
      {/* Le chiazze d'acqua più chiara e più fonda. */}
      <path d={`M-4 ${at(0.12)}Q30 ${at(0.05)} 46 ${at(0.2)}T20 ${at(0.42)}-4 ${at(0.4)}z`} fill="#fff" opacity=".07" />
      <path d={`M104 ${at(0.46)}Q66 ${at(0.42)} 60 ${at(0.6)}T84 ${at(0.82)} 104 ${at(0.8)}z`} fill="#fff" opacity=".07" />
      <path d={`M104 ${at(0.06)}Q74 ${at(0.12)} 80 ${at(0.26)}T104 ${at(0.34)}z`} fill="#0f5f70" opacity=".22" />
      <path d={`M-4 ${at(0.55)}Q26 ${at(0.56)} 22 ${at(0.72)}T-4 ${at(0.86)}z`} fill="#0f5f70" opacity=".22" />
      <g fill="none" stroke="#5cc4d1" strokeWidth="1.3" strokeLinecap="round">
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d={`M${(i * 37) % 86} ${24 + ((i * 53) % Math.max(1, high - 40))}q4-3 8 0t8 0`} />
        ))}
      </g>
      {/* I pesci, ombre sott'acqua. */}
      {(
        [
          [24, 0.3, 28],
          [78, 0.52, -150],
          [30, 0.66, -30],
        ] as const
      ).map(([x, y, turn]) => (
        <path
          key={x}
          d="M-6 0Q-1-3.6 4-.8L7.4-3v6L4 .8Q-1 3.6-6 0z"
          transform={`translate(${x} ${at(y)}) rotate(${turn})`}
          fill="#0f5f70"
          opacity=".4"
        />
      ))}
      {/* Le sponde: erba e sassi. */}
      {[0, 1].map((side) => (
        <g key={side} transform={side ? 'translate(100 0) scale(-1 1)' : undefined} stroke={INK} strokeWidth=".9" strokeLinejoin="round">
          <path d={`M-3-3H7Q3 ${at(0.12)} 6 ${at(0.24)}T3 ${at(0.48)} 6 ${at(0.72)} 4 ${at(0.88)} 9 ${high + 3}H-3z`} fill="#4fae62" />
          <path
            d={`M-3-3H4Q0 ${at(0.12)} 3 ${at(0.24)}T0 ${at(0.48)} 3 ${at(0.72)} 1 ${at(0.88)} 6 ${high + 3}H-3z`}
            fill="#68c777"
            stroke="none"
          />
          {[0.2, 0.44, 0.7].map((y, i) => (
            <g key={y} transform={`translate(${5 + (i % 2)} ${at(y + side * 0.09)})`}>
              <ellipse rx="4.6" ry="3.4" fill="#b9c0d4" />
              <path d="M-2.4-1.2q1.2-1 2.6-.8" stroke="#fff" strokeLinecap="round" fill="none" />
              <ellipse cx="2.2" cy="4" rx="3" ry="2.2" fill="#9aa3bd" />
            </g>
          ))}
          {/* Un fiore di ninfea. */}
          <g transform={`translate(${side ? 15 : 13} ${at(side ? 0.36 : 0.52)})`} strokeWidth=".7">
            {[-60, 60, -30, 30, 0].map((turn) => (
              <path key={turn} d="M0 2Q-3-2 0-6 3-2 0 2z" transform={`rotate(${turn})`} fill={turn ? '#ff9fd0' : '#ffd0e8'} />
            ))}
            <circle cy=".6" r="1.3" fill={YELLOW} />
          </g>
          <g transform={`translate(0 ${high})`} strokeLinecap="round" stroke="none">
            <path d="M3 0V-26M8 2V-18M13 2V-10" stroke="#2f8f57" strokeWidth="2.4" />
            <path d="M5 0Q5-14 12-22M10 2Q12-8 18-12" stroke="#3fa752" strokeWidth="2" fill="none" />
            <path d="M3-26V-34M8-18V-25" stroke={INK} strokeWidth="6" />
            <path d="M3-26V-34M8-18V-25" stroke="#8a5a34" strokeWidth="4.2" />
            <path d="M2.2-33V-29M7.2-24V-21" stroke="#b9804f" strokeWidth="1" />
          </g>
        </g>
      ))}
    </>
  )
}

type Phase = 'aspetta' | 'carica' | 'vola' | 'scorre' | 'fine'
function Play({ data, color, save, finish, error }: QuickPlayProps<FrogData, FrogMove>) {
  const [w] = useState(beginFrog)
  const run = useRef({
    phase: 'aspetta' as Phase,
    tick: 0,
    wait: 0,
    hold: 0,
    at: 0,
    held: false,
    last: null as Hop | null,
    jumps: [] as number[],
  })
  const [phase, setPhase] = useState<Phase>('aspetta')
  const [shown, setShown] = useState({ n: 0, points: 0 })
  const [note, setNote] = useState<{ points: number; key: number } | null>(null)
  const under = useRef<SVGGElement>(null)
  const next = useRef<SVGGElement>(null)
  const frog = useRef<SVGGElement>(null)
  const shade = useRef<SVGGElement>(null)
  const bar = useRef<SVGRectElement>(null)

  const go = (to: Phase) => {
    run.current.phase = to
    run.current.at = 0
    setPhase(to)
  }
  const load = () => {
    run.current.hold = 0
    run.current.wait = run.current.tick
    go('carica')
    play('quick.charge')
  }
  const hold = useHold(
    () => {
      run.current.held = true
      if (run.current.phase === 'aspetta') load()
    },
    () => {
      run.current.held = false
      if (run.current.phase !== 'carica') return
      go('vola')
      play('quick.jump')
    },
  )

  useTicks(
    () => {
      const r = run.current
      if (r.phase === 'fine') {
        r.at++
        return r.at < 40
      }
      r.at++
      r.tick++
      if (r.phase === 'carica') r.hold = Math.min(MAX_HOLD, r.tick - r.wait)
      // In aria: si atterra quando dice la regola, che conta attesa, carica e volo.
      if (r.phase === 'carica' && r.tick - r.wait >= MAX_HOLD) {
        go('vola')
        play('quick.jump')
      } else if (r.phase === 'vola' && r.at >= FLIGHT) {
        const jump = r.wait * 100 + r.hold
        r.last = hop(data, w, r.wait, r.hold)
        r.jumps.push(jump)
        save({ jumps: [...r.jumps] })
        setNote({ points: r.last.points, key: r.jumps.length })
        setShown((s) => ({ ...s, points: w.points }))
        play(r.last.points ? (r.last.points === 3 ? 'quick.neat' : 'quick.land') : 'quick.splash', { n: Math.min(10, w.neat) })
        if (w.over) {
          play(r.last.points ? 'game.win' : 'game.over', { after: 450 })
          finish({ jumps: [...r.jumps] })
          go('fine')
        } else go('scorre')
      } else if (r.phase === 'scorre' && r.at >= SETTLE) {
        r.tick = 0
        setShown({ n: w.hops.length, points: w.points })
        if (r.held) load()
        else go('aspetta')
      }
      return true
    },
    (part) => {
      const r = run.current
      const n = shown.n
      const pad = data.pads[n]
      // Lo stagno nuovo non è ancora disegnato: per un fotogramma resta com'era.
      if (!pad || ((r.phase === 'aspetta' || r.phase === 'carica') && w.hops.length !== n)) return
      const at = r.at - 1 + part
      let slide = 0
      let up = 0
      let along = 0
      let side = 0
      let drift = driftOf(pad, Math.max(0, r.tick - 1 + part))
      if (r.phase === 'vola') {
        const t = Math.min(1, at / FLIGHT)
        along = t
        up = 4 * t * (1 - t)
      }
      if (r.last && (r.phase === 'scorre' || r.phase === 'fine')) {
        along = 1
        drift = r.last.side
        if (r.phase === 'scorre') {
          const t = Math.min(1, at / SETTLE)
          slide = t * t * (3 - 2 * t)
          side = drift * slide
        }
      }
      const reach = reachOf(r.hold)
      // Scorrendo, la ninfea raggiunta viene giù al posto di quella di partenza, e la ranocchia si mette al centro.
      setAt(under.current, `translate(50 ${slide * pad.far})`)
      setAt(next.current, `translate(${50 + drift - side} ${-pad.far * (1 - slide)})`)
      const sunk = r.phase === 'fine' && r.last && !r.last.points ? Math.min(1, at / 18) : 0
      const squash = r.phase === 'carica' ? 1 - (0.3 * r.hold) / MAX_HOLD : 1
      const big = (1.15 + up * 0.55) * (1 - sunk * 0.75)
      setAt(frog.current, `translate(50 ${-reach * along * (1 - slide)}) scale(${big * (2 - squash)} ${big * squash})`)
      frog.current?.setAttribute('opacity', String(1 - sunk * 0.9))
      setAt(shade.current, `translate(${50 + up * 3} ${-reach * along * (1 - slide) + 2 + up * 7}) scale(${1 - up * 0.2})`)
      bar.current?.setAttribute('width', String((58 * (r.phase === 'carica' || r.phase === 'vola' ? r.hold : 0)) / MAX_HOLD))
    },
  )
  const fell = phase === 'fine' && note?.points === 0
  const pad = data.pads[shown.n]
  const before = data.pads[shown.n - 1]
  const after = data.pads[shown.n + 1]
  return (
    <Stage
      sky={WATER}
      sign={
        <>
          <Count>{shown.points}</Count> {shown.points === 1 ? 'punto' : 'punti'}
        </>
      }
      hint={shown.n === 0 && phase === 'aspetta' ? 'Tieni premuto, poi lascia' : null}
      over={phase === 'fine' ? (fell ? 'Splash!' : 'Arrivata!') : null}
      error={error}
      {...hold}
    >
      <Scene label="Una ranocchia salta sulle ninfee" back={(high) => <Pond high={high} />}>
        {(high) => (
          <>
            <g transform={`translate(0 ${high - FOOT})`}>
              <g ref={under} transform="translate(50 0)">
                <Leaf r={before?.r ?? 16} />
              </g>
              <g ref={next}>
                {pad && <Leaf r={pad.r} />}
                {phase === 'scorre' && pad && after && (
                  // La prossima arriva dall'alto insieme a tutto lo stagno.
                  <g transform={`translate(${driftOf(after, 0)} ${-after.far})`}>
                    <Leaf r={after.r} />
                  </g>
                )}
              </g>
              {fell && run.current.last && (
                <g transform={`translate(50 ${-run.current.last.reach})`}>
                  <g className={css.ripple} fill="none" stroke="#fff">
                    <circle r="8" strokeWidth="1.6" />
                    <circle r="13" strokeWidth="1.1" />
                  </g>
                </g>
              )}
              <g ref={shade}>
                <ellipse rx="6" ry="6.6" fill={INK} opacity=".22" />
              </g>
              <g ref={frog}>
                <Froggy color={color} legs={phase === 'vola'} />
              </g>
              {note && note.points > 0 && (phase === 'scorre' || phase === 'aspetta') && (
                <g key={note.key} transform="translate(50 -20)">
                  <text className={css.plus} fontSize={note.points === 3 ? 11 : 9} fill={note.points === 3 ? YELLOW : '#fff'}>
                    {note.points === 3 ? 'Centro! +3' : `+${note.points}`}
                  </text>
                </g>
              )}
            </g>
            <g transform={`translate(21 ${high - 13})`} opacity={shown.n === 0 && phase === 'aspetta' ? 0 : 1}>
              <rect x="-2" y="-2" width="62" height="9" rx="4.5" fill={INK} />
              <rect ref={bar} width="0" height="5" rx="2.5" fill={YELLOW} />
            </g>
          </>
        )}
      </Scene>
    </Stage>
  )
}

/** Dove si è atterrati in ogni ninfea, tutte insieme su una sola. */
function Last({ data, move, color }: QuickLastProps<FrogData, FrogMove>) {
  const end = playFrog(data, move)
  return (
    <svg viewBox="-50 -42 100 84" style={{ background: WATER }}>
      <Leaf r={31} />
      {end?.hops.map(({ off, points }, i) => {
        const r = data.pads[i]!.r / 31
        const far = Math.hypot(off[0] / r, off[1] / r)
        const near = Math.min(1, 38 / Math.max(1, far))
        const [x, y] = [(off[0] / r) * near, -(off[1] / r) * near]
        return points ? (
          <circle key={i} cx={x} cy={y} r="2.7" fill={color} stroke={INK} strokeWidth="1.1" />
        ) : (
          <path key={i} d={`M${x - 3} ${y - 3}l6 6m0-6l-6 6`} stroke={INK} strokeWidth="3" strokeLinecap="round" />
        )
      })}
    </svg>
  )
}

const Shot = ({ children }: { children: React.ReactNode }) => (
  <>
    <rect width="100" height="100" fill={WATER} />
    {children}
  </>
)
const At = ({ x, y, size = 1, children }: { x: number; y: number; size?: number; children: React.ReactNode }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>{children}</g>
)
export const frogClient = makeQuick({
  id: 'rana',
  rules: frogRules,
  Play,
  Last,
  title: 'Dove è atterrata',
  detail(data, move) {
    const end = playFrog(data, move)
    if (!end) return ''
    const jumps = end.hops.filter((h) => h.points).length
    return `${jumps} ${jumps === 1 ? 'salto' : 'salti'}, ${end.neat} al centro`
  },
  guide: [
    {
      text: 'Tieni premuto',
      art: (
        <Shot>
          <At x={36} y={60} size={1.5}>
            <Leaf r={15} />
            <Froggy color="#ff8270" />
          </At>
          <Finger x={74} y={42} size={0.9} />
          <rect x="14" y="88" width="72" height="8" rx="4" fill={INK} />
          <rect x="16" y="90" width="44" height="4" rx="2" fill={YELLOW} />
        </Shot>
      ),
    },
    {
      text: 'Lascia: salta',
      art: (
        <Shot>
          <At x={50} y={88}>
            <Leaf r={16} />
          </At>
          <At x={50} y={20}>
            <Leaf r={16} />
          </At>
          <path d="M50 78V36" stroke="#fff" strokeWidth="3" strokeDasharray="5 6" strokeLinecap="round" />
          <At x={50} y={54} size={1.9}>
            <Froggy color="#ff8270" legs />
          </At>
        </Shot>
      ),
    },
    {
      text: 'Al centro: +3',
      art: (
        <Shot>
          <At x={50} y={54} size={2.3}>
            <Leaf r={16} />
          </At>
          <text x="50" y="59" className={css.plus} style={{ animation: 'none' }} fontSize="16" fill="#fff">
            3
          </text>
          <text x="50" y="37" className={css.plus} style={{ animation: 'none' }} fontSize="13" fill="#fff">
            2
          </text>
          <text x="50" y="25" className={css.plus} style={{ animation: 'none' }} fontSize="11" fill="#fff">
            1
          </text>
        </Shot>
      ),
    },
  ],
  retry: 'Riprova con altre ninfee',
  tiebreak: 'A parità di punti vince chi ha fatto più salti.',
})
