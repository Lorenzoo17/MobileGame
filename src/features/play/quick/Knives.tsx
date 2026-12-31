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
import { BigTop, Bunting, Curtains, mix, Planks } from './decor.tsx'
import css from './Quick.module.css'

/** Il raggio del bersaglio, e quanto entra la lama. */
const R = 27
const DEEP = 7

/** Un coltello da circo con la punta in alto, in (0, 0). */
const Knife = ({ color }: { color: string }) => (
  <g stroke={INK} strokeWidth="1.1" strokeLinejoin="round">
    <path d="M0 0q3.4 5 3 14h-6Q-3.4 5 0 0z" fill="#f4f7ff" />
    <path d="M0 0q3.4 5 3 14H0z" fill="#aeb9d6" stroke="none" />
    <path d="M-1.5 5.4v6.4" stroke="#fff" strokeWidth=".9" strokeLinecap="round" />
    <path d="M0 0q3.4 5 3 14h-6Q-3.4 5 0 0z" fill="none" />
    <rect x="-3.8" y="13.4" width="7.6" height="2.6" rx="1.2" fill={YELLOW} />
    <rect x="-2.4" y="16" width="4.8" height="9.4" rx="1.6" fill={color} />
    <path d="M-2 18.6h4M-2 21.4h4" stroke={mix(color, INK, 45)} strokeWidth=".9" />
    <circle cy="26.2" r="1.9" fill={YELLOW} />
  </g>
)
const Star = () => (
  <>
    <circle r="8.4" fill={YELLOW} opacity=".25" />
    <path
      d="M0-6L1.8-2 6-1.6 2.8 1.4 3.8 5.8 0 3.4-3.8 5.8-2.8 1.4-6-1.6-1.8-2z"
      fill={YELLOW}
      stroke={INK}
      strokeWidth="1.1"
      strokeLinejoin="round"
    />
    <path d="M-3.4-.8L-1.2-1.2-.2-3.4" fill="none" stroke="#fff" strokeWidth=".9" strokeLinecap="round" />
  </>
)
/** Gli spicchi chiari e rossi del bersaglio: si vede bene quanto gira. */
const SLICES = Array.from({ length: 5 }, (_, i) => {
  const at = (n: number) => `${(Math.cos((n * Math.PI) / 5) * (R - 4)).toFixed(2)} ${(Math.sin((n * Math.PI) / 5) * (R - 4)).toFixed(2)}`
  return `M0 0L${at(i * 2)}A${R - 4} ${R - 4} 0 0 1 ${at(i * 2 + 1)}z`
}).join('')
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
      <circle r={R} fill="#8f5228" stroke={INK} strokeWidth="1.6" />
      <circle r={R - 2} fill="none" stroke="#c98b52" strokeWidth="1.6" />
      <circle r={R - 4} fill="#ffe3b3" />
      <path d={SLICES} fill="#f0685c" />
      <g fill="none" stroke={INK} strokeWidth=".8" strokeLinecap="round" opacity=".17">
        <path d="M-18-9a20 20 0 0 1 12-10M17 11a20 20 0 0 1-9 7M-20 3a20 20 0 0 0 6 11M12-15a19 19 0 0 1 7 8" />
        <path d="M-12-4a12.6 12.6 0 0 1 6-7M12 4a12.6 12.6 0 0 1-7 7" />
      </g>
      <circle r={R - 4} fill="none" stroke={INK} strokeWidth="1.2" />
      {Array.from({ length: 10 }, (_, i) => (
        <circle key={i} cy={R - 2} r="1.1" fill={YELLOW} stroke={INK} strokeWidth=".5" transform={`rotate(${i * 36 + 18})`} />
      ))}
      <g stroke={INK} strokeWidth="1.1">
        <circle r="13" fill="none" stroke="#fff7e0" strokeWidth="1.8" />
        <circle r="7.4" fill={YELLOW} />
        <circle r="4" fill={CORAL} />
      </g>
      <path d="M-2-1.6q.6-1 1.8-1" stroke="#fff" strokeWidth=".9" strokeLinecap="round" fill="none" />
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
/** Il coltello parte sempre alla stessa distanza dal legno, e il tutto sta fra il cartello e il pollice. */
const middleOf = (high: number) => Math.max(62, high * 0.42)
/** Il circo: il telone, il sipario, il palco e il cavalletto che regge il bersaglio, sotto al riflettore. */
const Ring = ({ high }: { high: number }) => {
  const y = middleOf(high)
  const floor = Math.max(18, high * 0.17)
  const foot = high - floor + 5
  return (
    <>
      <BigTop high={high} color="#7a2fb5" />
      <path d={`M42-4h16L88 ${foot + 2}H12z`} fill="#fff" opacity=".09" />
      <Planks high={high} floor={floor} color="#a8622f" />
      <ellipse cx="50" cy={foot + 1} rx="38" ry="5.4" fill="#fff" opacity=".2" />
      <ellipse cx="50" cy={foot + 1.4} rx="27" ry="3" fill={INK} opacity=".28" />
      <g stroke={INK} strokeWidth="1.3" strokeLinejoin="round">
        <path d={`M47 ${y}L25 ${foot}h7L52 ${y}zM53 ${y}L75 ${foot}h-7L48 ${y}z`} fill="#8f5228" />
        <path d={`M35 ${y + (foot - y) * 0.66}H65v4.4H35z`} fill="#c98b52" />
        <circle cx="50" cy={y + (foot - y) * 0.66 + 2.2} r="1" fill={YELLOW} strokeWidth=".6" />
      </g>
      <Curtains high={high} color="#c22f52" wide={12} />
      <Bunting />
    </>
  )
}
/** I coltelli ancora da lanciare, infilati nella rastrelliera. */
const Rack = ({ need, left, color }: { need: number; left: number; color: string }) => (
  <>
    <rect x="-9.6" y={-need * 6 + 1.4} width="26" height={need * 6 + 3.2} rx="3" fill="#8f5228" stroke={INK} strokeWidth="1.2" />
    <rect x="-7.4" y={-need * 6 + 3.6} width="21.6" height={need * 6 - 1.2} rx="1.8" fill="#5f3218" />
    {Array.from({ length: need }, (_, i) => (
      <g key={i} transform={`translate(9 ${-i * 6}) rotate(90) scale(.42)`} opacity={i < left ? 1 : 0.22}>
        <Knife color={i < left ? color : '#ffffff'} />
      </g>
    ))}
  </>
)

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
      <Scene label={`Il bersaglio numero ${show.disc + 1}: mancano ${left} coltelli`} back={(high) => <Ring high={high} />}>
        {(high) => {
          const y = middleOf(high)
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
              <g transform={`translate(13 ${Math.min(high - 6, y + R + REACH + 12)})`}>
                <Rack need={disc.need} left={left} color={color} />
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
