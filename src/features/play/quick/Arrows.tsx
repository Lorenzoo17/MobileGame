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
import css from './Quick.module.css'

/** Ogni direzione ha il suo colore: si riconosce ancora prima. */
const COLORS = [YELLOW, MINT, '#ff8270', '#74ccff']
const Arrow = ({ dir, fill = COLORS[dir]! }: { dir: Dir; fill?: string }) => (
  <path
    transform={`rotate(${dir * 90})`}
    d="M0-27L25-1H11V26H-11V-1H-25z"
    fill={fill}
    stroke={INK}
    strokeWidth="3.4"
    strokeLinejoin="round"
  />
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
        back={(high) => <Fair high={high} tents="#3b78e4" ground="#173f94" floor={22} />}
      >
        {(high) => (
          <>
            <g transform={`translate(50 ${high * 0.52})`}>
              <circle r="42" fill="#fff" opacity=".14" />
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
                <text y="44" className={css.call} fill="#fff" stroke={INK} strokeWidth="2.4" paintOrder="stroke">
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
