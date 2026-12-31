import { useEffect, useRef, useState } from 'react'
import {
  ARROWS_MS,
  arrowsRules,
  MIN_SWIPE_MS,
  readSwipes,
  STUN_MS,
  type ArrowsData,
  type ArrowsMove,
  type Dir,
} from '../../../../shared/quick/arrows.ts'
import { play } from '../../../audio/engine.ts'
import {
  CORAL,
  Count,
  Fair,
  Finger,
  INK,
  makeQuick,
  MINT,
  Scene,
  Stage,
  useSwipes,
  YELLOW,
  type QuickLastProps,
  type QuickPlayProps,
} from './Quick.tsx'
import { Bulbs, Clouds } from './decor.tsx'
import css from './Quick.module.css'

/** Ogni direzione ha il suo colore: si riconosce ancora prima. */
const COLORS = [YELLOW, MINT, '#ff8270', '#74ccff']
const Arrow = ({ dir, fill = COLORS[dir]! }: { dir: Dir; fill?: string }) => (
  <g transform={`rotate(${dir * 90})`} strokeLinejoin="round" strokeLinecap="round">
    <path d="M0-27L25-1H11V26H-11V-1H-25z" fill={fill} />
    <path d="M0-27L25-1H11V26H0z" fill={INK} opacity=".13" />
    <path d="M-15.4-4.4L-.6-19.8M-6.6 4V20.4" fill="none" stroke="#fff" strokeWidth="3.2" opacity=".8" />
    <path d="M0-27L25-1H11V26H-11V-1H-25z" fill="none" stroke={INK} strokeWidth="3.4" />
  </g>
)
/** L'insegna tonda con le lampadine: la freccia si accende lì dentro. */
const Board = ({ high }: { high: number }) => (
  <g transform={`translate(50 ${high * 0.52})`} strokeLinejoin="round">
    <g stroke={INK} strokeWidth="1.4">
      <path d={`M-19 30h6v${high}h-6zM13 30h6v${high}h-6z`} fill="#c7d4f5" />
      <path d={`M-17.4 44v${high}M14.6 44v${high}`} stroke="#fff" />
    </g>
    <circle cy="2.4" r="45.4" fill={INK} opacity=".3" />
    <circle r="45" fill={CORAL} stroke={INK} strokeWidth="1.8" />
    <path d="M-39-14.6A41.8 41.8 0 0 1-9-41" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity=".5" />
    <circle r="36.6" fill="#12398f" stroke={INK} strokeWidth="1.6" />
    <circle r="32.6" fill="none" stroke="#fff" strokeWidth=".9" strokeDasharray="1 3.2" strokeLinecap="round" opacity=".45" />
    <circle r="28" fill="#fff" opacity=".07" />
    <Bulbs r={40.8} n={20} size={1.7} />
    {[0, 90, 180, 270].map((turn) => (
      <path key={turn} d="M-2.6-29.8L0-33.4 2.6-29.8z" transform={`rotate(${turn})`} fill={YELLOW} opacity=".9" />
    ))}
  </g>
)

function Play({ data, save, finish, error }: QuickPlayProps<ArrowsData, ArrowsMove>) {
  const run = useRef({ swipes: [] as number[], last: 0, free: 0, right: 0, start: 0, over: false })
  const [right, setRight] = useState(0)
  const [wrong, setWrong] = useState(0)
  const [started, setStarted] = useState(false)
  const [over, setOver] = useState(false)
  const [stun, setStun] = useState(false)

  const swipe = (dir: Dir) => {
    const r = run.current
    const now = Math.round(performance.now())
    const first = !r.swipes.length
    if (r.over || (!first && (now < r.free || now - r.last < MIN_SWIPE_MS || now - r.start > ARROWS_MS))) return
    if (first) {
      r.start = r.last = now
      setStarted(true)
    }
    r.swipes.push((now - r.last) * 4 + dir)
    r.last = now
    save({ swipes: [...r.swipes] })
    if (dir === data.dirs[r.right]) {
      r.right++
      setRight(r.right)
      play('quick.swipe', { n: dir })
    } else {
      r.free = now + STUN_MS
      setWrong((n) => n + 1)
      setStun(true)
      setTimeout(() => setStun(false), STUN_MS)
      play('quick.bad')
    }
  }
  useEffect(() => {
    if (!started) return
    const ticks = [3, 2, 1].map((left) => setTimeout(() => play('game.tick'), ARROWS_MS - left * 1000))
    const end = setTimeout(() => {
      run.current.over = true
      setOver(true)
      play('game.win')
      finish({ swipes: [...run.current.swipes] })
    }, ARROWS_MS)
    return () => [...ticks, end].forEach(clearTimeout)
  }, [started]) // eslint-disable-line react-hooks/exhaustive-deps
  const dir = data.dirs[right]!
  const before = right ? data.dirs[right - 1]! : null
  return (
    <Stage
      sky="#1f5fd6"
      sign={
        <>
          <Count>{right}</Count> {right === 1 ? 'freccia' : 'frecce'}
        </>
      }
      clock={started ? ARROWS_MS : null}
      hint={started ? null : 'Striscia dove dice la freccia'}
      over={over ? 'Tempo!' : null}
      error={error}
      {...useSwipes(swipe)}
    >
      <Scene
        label={`Striscia ${['in su', 'a destra', 'in giù', 'a sinistra'][dir]}`}
        back={(high) => (
          <>
            <Fair high={high} tents="#3b78e4" ground="#173f94" floor={22}>
              <Clouds
                color="#5b93f0"
                at={[
                  [12, 40, 0.9],
                  [90, 47, 0.8],
                ]}
              />
            </Fair>
            <Board high={high} />
          </>
        )}
      >
        {(high) => (
          <>
            <g transform={`translate(50 ${high * 0.52})`}>
              {before !== null && (
                <g
                  key={`via-${right}`}
                  className={css.gone}
                  style={{ '--dx': `${[0, 60, 0, -60][before]}px`, '--dy': `${[-60, 0, 60, 0][before]}px` } as React.CSSProperties}
                >
                  <Arrow dir={before} />
                </g>
              )}
              <g key={`qui-${right}`} className={css.arrow}>
                <g key={wrong} className={stun ? css.shake : undefined}>
                  <Arrow dir={dir} fill={stun ? '#9aa7c7' : undefined} />
                </g>
              </g>
              {stun && (
                <text y="4" className={css.call} fill="#fff" stroke={INK} strokeWidth="2.4" paintOrder="stroke">
                  Sbagliata!
                </text>
              )}
            </g>
          </>
        )}
      </Scene>
    </Stage>
  )
}

/** Quante giuste in ogni pezzo di tre secondi. */
function Last({ data, move, color }: QuickLastProps<ArrowsData, ArrowsMove>) {
  const bars = Array<number>(10).fill(0)
  let at = 0
  let n = 0
  for (const swipe of move.swipes) {
    at += Math.floor(swipe / 4)
    if (swipe % 4 !== data.dirs[n]) continue
    n++
    bars[Math.min(9, Math.floor(at / 3_000))]!++
  }
  const most = Math.max(8, ...bars)
  return (
    <svg viewBox="0 0 100 72" style={{ background: '#1f5fd6' }}>
      {bars.map((bar, i) => (
        <g key={i}>
          <rect
            x={4 + i * 9.3}
            y={64 - (bar / most) * 50}
            width="7.6"
            height={(bar / most) * 50 + 2}
            rx="2"
            fill={color}
            stroke={INK}
            strokeWidth=".8"
          />
          <text x={7.8 + i * 9.3} y={61 - (bar / most) * 50} fontSize="6.4" fontWeight="900" textAnchor="middle" fill="#fff">
            {bar}
          </text>
        </g>
      ))}
    </svg>
  )
}

const Shot = ({ dir, fill, children }: { dir: Dir; fill?: string; children?: React.ReactNode }) => (
  <>
    <rect width="100" height="100" fill="#1f5fd6" />
    <g transform="translate(50 46)">
      <Arrow dir={dir} fill={fill} />
    </g>
    {children}
  </>
)
export const arrowsClient = makeQuick({
  id: 'frecce',
  rules: arrowsRules,
  Play,
  Last,
  title: 'Le frecce ogni tre secondi',
  detail(data, move) {
    const end = readSwipes(data, move)!
    return `${end.wrong} ${end.wrong === 1 ? 'sbagliata' : 'sbagliate'}`
  },
  guide: [
    { text: 'Guarda la freccia', art: <Shot dir={1} /> },
    {
      text: 'Striscia di là',
      art: (
        <Shot dir={1}>
          <path d="M20 78h38" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeDasharray="1 10" />
          <Finger x={68} y={70} size={0.8} />
        </Shot>
      ),
    },
    {
      text: 'Se sbagli, fermo',
      art: (
        <Shot dir={1} fill="#9aa7c7">
          <path d="M78 74l14 14M92 74L78 88" stroke={CORAL} strokeWidth="6" strokeLinecap="round" />
        </Shot>
      ),
    },
  ],
  retry: 'Riprova',
  tiebreak: 'A parità di frecce vince chi ha fatto prima l’ultima.',
})
