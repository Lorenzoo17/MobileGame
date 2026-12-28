import { useRef, useState } from 'react'
import {
  angleAt,
  beginKnives,
  FLY,
  knivesPoints,
  KNIVES_TICKS,
  knivesRules,
  playKnives,
  STAR_POINTS,
  SWAP,
  throwKnife,
  type Disc,
  type KnivesData,
  type KnivesMove,
} from '../../../../shared/quick/knives.ts'
import { play } from '../../../audio/engine.ts'
import {
  CORAL,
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
import css from './Quick.module.css'

/** Il raggio del bersaglio, e quanto entra la lama. */
const R = 27
const DEEP = 7

/** Un coltello da circo con la punta in alto, in (0, 0). */
const Knife = ({ color }: { color: string }) => (
  <g stroke={INK} strokeWidth="1.1" strokeLinejoin="round">
    <path d="M0 0q3.4 5 3 14h-6Q-3.4 5 0 0z" fill="#eef3ff" />
    <rect x="-3.8" y="13.4" width="7.6" height="2.6" rx="1.2" fill={YELLOW} />
    <rect x="-2.4" y="16" width="4.8" height="11" rx="2.2" fill={color} />
  </g>
)
const Star = () => (
  <path
    d="M0-6L1.8-2 6-1.6 2.8 1.4 3.8 5.8 0 3.4-3.8 5.8-2.8 1.4-6-1.6-1.8-2z"
    fill={YELLOW}
    stroke={INK}
    strokeWidth="1.1"
    strokeLinejoin="round"
  />
)
/** Il bersaglio e tutto quello che gira con lui. */
function Wood({ disc, stuck, star, color, crash }: { disc: Disc; stuck: number[]; star: boolean; color: string; crash?: number | null }) {
  const at = (spot: number) => `rotate(${spot * 360}) translate(0 ${R - DEEP})`
  return (
    <>
      {disc.old.map((spot) => (
        <g key={spot} transform={at(spot)}>
          <Knife color="#8a7bb8" />
        </g>
      ))}
      {stuck.map((spot, i) => (
        <g key={i} transform={at(spot)}>
          <Knife color={color} />
        </g>
      ))}
      <g stroke={INK} strokeWidth="1.4">
        <circle r={R} fill="#b9743f" />
        <circle r={R - 4} fill="#f0c48a" />
      </g>
      <g fill="none" stroke="#d79b5c" strokeWidth="1.3">
        <circle r="16" />
        <path d="M-9-3a9 9 0 0 1 17-2M7 5a9 9 0 0 1-14 1" />
      </g>
      <circle r="5" fill={CORAL} stroke={INK} strokeWidth="1.2" />
      {disc.star !== null && !star && (
        <g transform={`rotate(${disc.star * 360}) translate(0 ${R + 7})`}>
          <Star />
        </g>
      )}
      {crash != null && (
        <g transform={`rotate(${crash * 360}) translate(0 ${R + 9}) rotate(38)`}>
          <Knife color={CORAL} />
        </g>
      )}
    </>
  )
}

/** Quello che si vede: resta indietro finché il coltello non è arrivato e finché il bersaglio pieno non se n'è andato. */
type Show = { disc: number; stuck: number[]; star: boolean; crash: number | null; points: number }

function Play({ data, color, save, finish, error }: QuickPlayProps<KnivesData, KnivesMove>) {
  const [w] = useState(beginKnives)
  const run = useRef({
    tick: 0,
    throws: [] as number[],
    last: 0,
    flying: null as { at: number; next: Show; hit: 'star' | 'wood' | 'crash' } | null,
    since: 0,
  })
  const [show, setShow] = useState<Show>({ disc: 0, stuck: [], star: false, crash: null, points: 0 })
  const wheel = useRef<SVGGElement>(null)
  const blade = useRef<SVGGElement>(null)
  const disc = data.discs[show.disc]!
  const over = show.crash !== null || run.current.tick >= KNIVES_TICKS

  const tap = () => {
    const r = run.current
    if (w.over || r.flying || r.tick >= KNIVES_TICKS) return
    const before = { disc: w.disc, stars: w.stars, stuck: [...w.stuck], star: w.star }
    const at = Math.max(r.tick, w.tick)
    // Un tocco un attimo prima che il coltello sia pronto vale lo stesso; molto prima no.
    if (at - r.tick > 5 || !throwKnife(data, w, at)) return
    r.throws.push(at - r.last)
    r.last = at
    save({ throws: [...r.throws] })
    const spot = w.crash ?? angleSpot(data.discs[before.disc]!, at + FLY - r.since)
    const star = w.stars > before.stars
    r.flying = {
      at,
      hit: w.crash !== null ? 'crash' : star ? 'star' : 'wood',
      next: {
        disc: before.disc,
        stuck: w.crash !== null ? before.stuck : [...before.stuck, spot],
        star: before.star || star,
        crash: w.crash,
        points: knivesPoints(w),
      },
    }
    play('quick.throw')
  }
  useKeys({ ' ': tap })
  useTicks(
    () => {
      const r = run.current
      if (r.tick >= KNIVES_TICKS || (w.over && !r.flying)) return false
      r.tick++
      const { flying } = r
      if (flying && r.tick >= flying.at + FLY) {
        r.flying = null
        setShow(flying.next)
        play(flying.hit === 'crash' ? 'quick.clang' : 'quick.thunk')
        if (flying.hit === 'star') play('quick.star')
        if (flying.hit === 'crash') play('game.over', { after: 450 })
        else if (w.disc > flying.next.disc) play('game.win', { after: 120 })
        if (w.over) finish({ throws: [...r.throws] })
      }
      // Il bersaglio nuovo entra a metà della pausa.
      if (!w.over && w.disc > show.disc && !r.flying && r.tick >= w.since - SWAP / 2) {
        r.since = w.since
        setShow((s) => ({ ...s, disc: w.disc, stuck: [], star: false }))
      }
      if (r.tick >= KNIVES_TICKS) finish({ throws: [...r.throws] })
      return true
    },
    (part) => {
      const r = run.current
      const now = r.tick - 1 + part
      if (w.crash === null || r.flying) setAt(wheel.current, `rotate(${angleAt(disc, now - r.since) * 360})`)
      const fly = r.flying ? Math.max(0, Math.min(1, (now - r.flying.at) / FLY)) : 0
      const ready = r.flying ? 0 : Math.max(0, Math.min(1, (w.tick - now) / 8))
      setAt(blade.current, `translate(0 ${-fly * REACH + ready * 26})`)
    },
  )
  const left = disc.need - show.stuck.length
  return (
    <Stage
      sky="#7a2fb5"
      sign={
        <>
          <Count>{show.points}</Count> {show.points === 1 ? 'punto' : 'punti'}
        </>
      }
      hint={show.points === 0 && !over ? 'Tocca per lanciare' : null}
      over={over ? (show.crash === null ? 'Tempo!' : 'Clang!') : null}
      error={error}
      onPointerDown={tap}
    >
      <Scene
        label={`Il bersaglio numero ${show.disc + 1}: mancano ${left} coltelli`}
        back={(high) => <Fair high={high} tents="#8d43c7" ground="#4a1f7d" floor={22} />}
      >
        {(high) => {
          // Il coltello parte sempre alla stessa distanza dal legno, e il tutto sta fra il cartello e il pollice.
          const y = Math.max(62, high * 0.42)
          return (
            <>
              <g transform={`translate(50 ${y})`}>
                <g key={show.disc} className={css.pop}>
                  <g ref={wheel}>
                    <Wood disc={disc} stuck={show.stuck} star={show.star} color={color} crash={show.crash} />
                  </g>
                </g>
                {!over && left > 0 && (
                  <g transform={`translate(0 ${R - DEEP + REACH})`}>
                    <g ref={blade}>
                      <Knife color={color} />
                    </g>
                  </g>
                )}
              </g>
              <g transform={`translate(15 ${y + R + REACH + 12})`}>
                {Array.from({ length: disc.need }, (_, i) => (
                  <g key={i} transform={`translate(0 ${-i * 6}) rotate(90) scale(.42)`} opacity={i < left ? 1 : 0.25}>
                    <Knife color={i < left ? color : '#ffffff'} />
                  </g>
                ))}
              </g>
            </>
          )
        }}
      </Scene>
    </Stage>
  )
}
/** Quanta strada fa il coltello. */
const REACH = 44
const angleSpot = (disc: Disc, ticks: number) => {
  const spot = -angleAt(disc, ticks)
  return spot - Math.floor(spot)
}

function Last({ data, move, color }: QuickLastProps<KnivesData, KnivesMove>) {
  const w = playKnives(data, move)!
  return (
    <svg viewBox="-52 -52 104 104" style={{ background: '#7a2fb5' }}>
      <g transform={w.crash === null ? undefined : `rotate(${-w.crash * 360 - 50})`}>
        <Wood disc={data.discs[Math.min(w.disc, data.discs.length - 1)]!} stuck={w.stuck} star={w.star} color={color} crash={w.crash} />
      </g>
    </svg>
  )
}

const plain: Disc = { speed: 0, wobble: 0, period: 1, start: 0, old: [0.2], star: null, need: 1 }
const Shot = ({ disc = plain, stuck, crash, star = false }: { disc?: Disc; stuck: number[]; crash?: number; star?: boolean }) => (
  <>
    <rect width="100" height="100" fill="#7a2fb5" />
    <g transform="translate(50 42) scale(.92)">
      <Wood disc={disc} stuck={stuck} star={star} color="#ff8270" crash={crash} />
    </g>
  </>
)
export const knivesClient = makeQuick({
  id: 'coltelli',
  rules: knivesRules,
  Play,
  Last,
  title: 'L’ultimo bersaglio',
  detail(data, move) {
    const w = playKnives(data, move)!
    return `${w.knives} ${w.knives === 1 ? 'coltello' : 'coltelli'}, ${w.stars} ${w.stars === 1 ? 'stella' : 'stelle'}`
  },
  guide: [
    {
      text: 'Tocca: lanci',
      art: (
        <>
          <Shot stuck={[0.62, 0.02]} />
          <Finger x={76} y={64} size={0.8} />
        </>
      ),
    },
    { text: 'Non toccarli', art: <Shot stuck={[0.02, 0.62]} crash={0.05} /> },
    { text: `Stella: +${STAR_POINTS}`, art: <Shot disc={{ ...plain, star: 0.02 }} stuck={[0.62]} /> },
  ],
  retry: 'Riprova con altri bersagli',
  tiebreak: 'A parità di punti vince chi ha lanciato più in fretta.',
})
