import { Footprints, Hand, Wind, Zap } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  BALANCE_LIMIT_MS,
  begin,
  bonusOf,
  countBalance,
  FALL,
  generateBalanceData,
  loadsAt,
  MAX_PRESSES,
  pointsOf,
  ropeAt,
  STEADY,
  step,
  TICK_MS,
  walk,
  windAt,
  type BalanceData,
  type BalanceMove,
  type Command,
  type World,
} from '../../../../shared/balance.ts'
import { play } from '../../../audio/engine.ts'
import { Button } from '../../../components/Button.tsx'
import { FormError } from '../../../components/FormError.tsx'
import { useCurrentUser } from '../../auth/currentUser.ts'
import type { ClientGame, VisibleResults } from '../games/types.ts'
import { GAME_WORDS } from '../games/words.ts'
import card from '../rounds/card.module.css'
import {
  EntryList,
  makePractice,
  makeTimed,
  useRivals,
  useRoundSender,
  Who,
  type RoundGame,
  type RoundPlayProps,
  type RoundRevealProps,
} from '../rounds/RoundFlow.tsx'
import css from './balanceClient.module.css'
import { Front, type Picture } from './Front.tsx'
import { LOAD_NAMES, loadsNear, lookOf, LOOKS, nearRope, windSoon } from './look.ts'
import type { Film } from './RopeScene.tsx'

const loadScene = () => import('./RopeScene.tsx')
const RopeScene = lazy(loadScene)

/** Dopo la caduta si guarda il rimbalzo nella rete. */
const END_PAUSE_MS = 1_900
/** Un vuoto fra due fotogrammi più lungo di così è un inceppo: la camminata aspetta, invece di saltare avanti. */
const HICCUP_MS = 80
const NO_MOVE: BalanceMove = { presses: [] }
/** Da questa inclinazione la corda scricchiola: si sta per cadere. */
const SCARY = 0.55

const pointsText = GAME_WORDS.equilibrio.score
const scoreOf = (data: BalanceData, move: BalanceMove | null) => countBalance(data, move ?? NO_MOVE)?.score ?? 0
const metresText = (w: World) => `${Math.floor(w.x).toLocaleString('it-IT')} ${Math.floor(w.x) === 1 ? 'metro' : 'metri'}`
const END_TEXT = { rete: 'Nella rete!', arrivo: 'Fino in fondo!' }

// ---------------------------------------------------------------- La camminata

type Side = 1 | 2
/** L'annuncio sotto ai punti: cosa sta per succedere. */
type Notice = { id: number; text: string; wind?: -1 | 1 }
const KEYS: Record<string, Side> = { ArrowLeft: 1, a: 1, ArrowRight: 2, d: 2 }

function Play({ current, error, color, onMove }: RoundPlayProps<BalanceData, BalanceMove>) {
  const data = current.view
  const me = useCurrentUser()
  const sender = useRoundSender<BalanceMove>(onMove, current.endsAt, error)
  /** Quello che la scena legge a ogni fotogramma: così si muove tutto senza ridisegnare la pagina. */
  const film = useRef<Film>(null!)
  film.current ??= { w: begin(), was: { x: 0, lean: 0 }, part: 1, fell: null }
  const needle = useRef<SVGGElement>(null)
  /** Le dita appoggiate, e da che parte; i comandi aspettano il prossimo scatto, uno per volta. */
  const fingers = useRef(new Map<number | string, Side>())
  const queue = useRef<Command[]>([])
  const [score, setScore] = useState({ points: 0, metres: 0, bonus: 1, steady: true })
  const [running, setRunning] = useState(false)
  const [notice, setNotice] = useState<Notice | null>(null)
  /** Sulla prima corda si fa vedere dove toccare: 0 da nessuna parte. */
  const [help, setHelp] = useState<0 | Side>(0)
  const [started, setStarted] = useState(false)
  const [end, setEnd] = useState<'rete' | 'arrivo' | null>(null)
  const [ready, setReady] = useState(false)
  const onReady = useCallback(() => setReady(true), [])

  useEffect(() => {
    sender.latest.current ??= NO_MOVE
    if (!ready) return
    const scene = film.current
    const w = scene.w
    const presses: number[] = []
    let last = 0
    let count = 0
    let sent = false
    let creaked = 0
    let steps = 0
    let from = Date.now()
    let seen = from
    const tell = (text: string, wind?: -1 | 1) => setNotice({ id: ++count, text, wind })
    let id = requestAnimationFrame(function tick() {
      const now = Date.now()
      const gap = now - seen
      if (gap > HICCUP_MS && gap < 1_000) from += gap - HICCUP_MS
      seen = now
      const due = (now - from) / TICK_MS
      while (!w.over && w.tick + 1 <= due) {
        // Finiti i comandi che si possono mandare, si lascia soltanto.
        const command = presses.length < MAX_PRESSES ? (queue.current.shift() ?? null) : null
        if (command !== null) {
          presses.push((w.tick - last) * 4 + command)
          last = w.tick
          sender.latest.current = { presses: [...presses] }
        }
        const [rope, wind, near] = [ropeAt(data, w.x), windSoon(data, w.x), loadsNear(data, w.x)]
        scene.was = { x: w.x, lean: w.lean }
        step(data, w, command)
        if (command === 1 || command === 2) play('balance.push', { n: command })
        else if (command === 3) {
          setRunning(w.running)
          play(w.running ? 'balance.run' : 'balance.slow')
        }

        // Che cosa è cambiato in questo scatto.
        const next = ropeAt(data, w.x)
        if (next !== rope) {
          setStarted(true)
          if (next < 0 && rope >= 0) {
            play('game.mark', { n: rope })
            tell(`Torre ${rope + 1}!`)
          } else if (next > 0) tell('Corda più ballerina')
        }
        const blows = windSoon(data, w.x)
        if (blows && !wind) {
          play('balance.wind')
          tell('Vento!', blows.side)
        }
        for (const { load, index, stage } of loadsNear(data, w.x)) {
          const before = near.find((it) => it.index === index)
          if (!before) tell(LOAD_NAMES[load[3]])
          else if (before.stage < 0 && stage === 0) play(`balance.${load[3]}`)
          else if (before.stage === 0 && stage > 0) play('balance.off')
        }
        const pace = Math.floor(w.x / (w.running ? 1.2 : 0.87))
        if (pace !== steps) {
          steps = pace
          play('balance.step', { n: pace % 2 })
        }
        if (Math.abs(w.lean) > SCARY && w.tick - creaked > 40 && !w.over) {
          creaked = w.tick
          play('balance.creak')
        }
      }
      if (w.over && !sent) {
        sent = true
        scene.fell = w.over === 'rete' ? performance.now() : null
        setEnd(w.over)
        if (w.over === 'rete') {
          play('balance.fall')
          play('balance.net', { after: 620 })
        }
        play(w.over === 'rete' ? 'game.over' : 'game.win', { after: w.over === 'rete' ? 1_050 : 0 })
        sender.sendAfter({ presses: [...presses] }, END_PAUSE_MS)
      }
      scene.part = w.over ? 1 : Math.max(0, Math.min(1, due - w.tick))
      const lean = scene.was.lean + (w.lean - scene.was.lean) * scene.part
      needle.current?.setAttribute('transform', `rotate(${(Math.max(-1, Math.min(1, lean / FALL)) * ARC).toFixed(1)})`)
      const now2 = { points: pointsOf(w), metres: Math.floor(w.x), bonus: bonusOf(data, w), steady: Math.abs(w.lean) <= STEADY }
      setScore((known) =>
        known.points === now2.points && known.metres === now2.metres && known.bonus === now2.bonus && known.steady === now2.steady
          ? known
          : now2,
      )
      setHelp(ropeAt(data, w.x) === 0 && !w.over && Math.abs(w.lean + w.spin * 0.4) > 0.09 ? (w.lean + w.spin * 0.4 > 0 ? 1 : 2) : 0)
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [data, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  const press = (id: number | string, side: Side) => {
    fingers.current.set(id, side)
    queue.current.push(side)
  }
  /** Alzando un dito si torna a spingere dove c'è ancora l'altro, se c'è. */
  const lift = (id: number | string) => {
    if (!fingers.current.delete(id)) return
    queue.current.push([...fingers.current.values()].at(-1) ?? 0)
  }
  const change = () => queue.current.push(3)
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      const side = KEYS[event.key]
      if (!side && event.key !== ' ') return
      event.preventDefault()
      if (event.type === 'keyup') lift(event.key)
      else if (event.repeat) return
      else if (side) press(event.key, side)
      else change()
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
    }
  }, [])
  const touch = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    // Così il dito si segue anche se esce dallo schermo di gioco.
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Un dito già sparito: non importa.
    }
    press(event.pointerId, event.clientX < left + width / 2 ? 1 : 2)
  }
  const untouch = (event: PointerEvent<HTMLDivElement>) => lift(event.pointerId)

  return (
    <div className={css.play} onPointerDown={touch} onPointerUp={untouch} onPointerCancel={untouch} onLostPointerCapture={untouch}>
      <div className={css.scene} role="img" aria-label={`Sulla corda: ${pointsText(score.points)}, ${score.metres} metri`}>
        <Suspense fallback={null}>
          <RopeScene data={data} film={film} onReady={onReady} color={color} shape={me.avatar.shape} />
        </Suspense>
      </div>
      <div className={css.top}>
        <p className={css.sign}>
          <span>
            <b className={css.count}>{score.points}</b> {score.points === 1 ? 'punto' : 'punti'}
          </span>
          <span className={`${css.bonus} ${score.bonus > 1 ? css.lit : ''} ${score.bonus > 2 ? css.hot : ''}`}>×{score.bonus}</span>
        </p>
        {end ? (
          <p className={css.over}>{END_TEXT[end]}</p>
        ) : (
          notice && (
            <p key={notice.id} className={css.notice} onAnimationEnd={() => setNotice((now) => (now?.id === notice.id ? null : now))}>
              {notice.wind && <Wind size={22} strokeWidth={2.75} aria-hidden="true" style={{ scale: `${notice.wind} 1` }} />}
              {notice.text}
            </p>
          )
        )}
        <FormError message={error} />
      </div>
      {([1, 2] as const).map((side) => (
        <p key={side} className={`${css.help} ${side === 1 ? css.left : css.right} ${help === side ? '' : css.gone}`} aria-hidden="true">
          <Hand size={30} strokeWidth={2.4} />
          Tocca qui
        </p>
      ))}
      <div className={end ? `${css.bottom} ${css.gone}` : css.bottom}>
        {!started && !end && (
          <p className={css.hint} aria-hidden="true">
            Pendi da un lato? Tocca dall’altro
          </p>
        )}
        <Gauge ref={needle} />
        <button
          type="button"
          className={running ? `${css.pace} ${css.fast}` : css.pace}
          aria-pressed={running}
          onPointerDown={(event) => {
            // Il dito sul bottone non è una spinta.
            event.stopPropagation()
            change()
          }}
          onClick={(event) => event.detail === 0 && change()}
        >
          {running ? <Footprints size={22} strokeWidth={2.6} aria-hidden="true" /> : <Zap size={22} strokeWidth={2.6} aria-hidden="true" />}
          {running ? 'Rallenta' : 'Corri: punti ×2'}
        </button>
      </div>
    </div>
  )
}

/** L'arco dell'equilibrio: quanto gira la lancetta, e la parte verde dove i metri valgono il doppio. */
const ARC = 62
const point = (deg: number, r: number) =>
  `${(Math.sin((deg * Math.PI) / 180) * r).toFixed(1)} ${(-Math.cos((deg * Math.PI) / 180) * r).toFixed(1)}`
const arc = (a: number, b: number) => `M${point(a, 100)}A100 100 0 0 1 ${point(b, 100)}`
const GREEN = (STEADY / FALL) * ARC
const Gauge = ({ ref }: { ref: React.Ref<SVGGElement> }) => (
  <svg className={css.gauge} viewBox="-104 -114 208 74" aria-hidden="true">
    <path d={arc(-ARC, ARC)} fill="none" stroke="#1d1445" strokeWidth="26" strokeLinecap="round" />
    <path d={arc(-ARC, ARC)} fill="none" stroke="#ff5a4e" strokeWidth="16" strokeLinecap="round" />
    <path d={arc(-ARC * 0.6, ARC * 0.6)} fill="none" stroke="#ffc531" strokeWidth="16" />
    <path d={arc(-GREEN, GREEN)} fill="none" stroke="#19c98f" strokeWidth="16" />
    <g ref={ref}>
      <path d="M0 -84L-11 -60H11Z" fill="#ffffff" stroke="#1d1445" strokeWidth="5" strokeLinejoin="round" />
    </g>
  </svg>
)

// ---------------------------------------------------------------- Le camminate già fatte

/** Il filmato della fine: quanto è lungo, e ogni quanti scatti c'è una figura. */
const [CLIP_TICKS, CLIP_GAP] = [300, 2]
type Clip = { frames: Picture[]; end: World; ropes: number }
function clipOf(data: BalanceData, move: BalanceMove): Clip {
  const end = walk(data, move)!
  const frames: Picture[] = []
  walk(data, move, (w) => {
    if (!w.over && (w.tick <= end.tick - CLIP_TICKS || w.tick % CLIP_GAP)) return
    frames.push({
      lean: w.lean,
      wind: Math.sign(windAt(data, w.x)) as -1 | 0 | 1,
      loads: loadsAt(data, w.x).map(([, , side, kind]) => ({ side, kind })),
      look: lookOf(nearRope(data, w.x)),
      down: w.over === 'rete',
    })
  })
  return { frames, end, ropes: data.ropes.filter(([, to]) => to <= end.x).length }
}
const extrasText = ({ end, ropes }: Clip) => (ropes ? `${metresText(end)}, ${ropes} ${ropes === 1 ? 'torre' : 'torri'}` : metresText(end))

function Reveal({ done, color }: RoundRevealProps<BalanceData, BalanceMove>) {
  const me = useCurrentUser()
  const clip = useMemo(() => clipOf(done.view, done.move ?? NO_MOVE), [done])
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <div className={css.small}>
        <Front picture={clip.frames.at(-1)!} color={color} shape={me.avatar.shape} label="La fine della camminata" />
      </div>
      <p className={card.title}>{END_TEXT[clip.end.over!]}</p>
      <p>
        <span className={card.big}>{pointsText(pointsOf(clip.end))}</span> <span className={card.soft}>{extrasText(clip)}</span>
      </p>
    </div>
  )
}

const balanceRounds: RoundGame<BalanceData, BalanceMove> = {
  bare: true,
  stepLabel: () => 'Camminata',
  stepDetail: ({ view, move }) => pointsText(scoreOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}
const Timed = makeTimed(balanceRounds)
const Practice = makePractice<BalanceData, BalanceData, BalanceMove>(balanceRounds, {
  generate: () => generateBalanceData(),
  view: (data) => data,
  limitsMs: () => [BALANCE_LIMIT_MS],
  outcome: ([done]) => pointsText(done ? scoreOf(done.view, done.move) : 0),
  retryLabel: 'Riprova su altre corde',
})

// ---------------------------------------------------------------- Lo schemino

const calm: Picture = { lean: 0, wind: 0, loads: [], look: LOOKS[0]!, down: false }
const GUIDE: { text: string; picture: Picture; finger?: boolean }[] = [
  { text: 'Tocca di là', picture: { ...calm, lean: 0.36 }, finger: true },
  { text: 'Il vento', picture: { ...calm, lean: 0.2, wind: 1 } },
  { text: 'Un peso', picture: { ...calm, lean: -0.12, loads: [{ side: -1, kind: 'gattino' }] } },
]
function Guide() {
  const shape = useCurrentUser().avatar.shape
  // Mentre si leggono le regole si prepara la scena: quando si comincia è già pronta.
  useEffect(() => void loadScene(), [])
  return (
    <figure className={card.guide}>
      <ol className={card.guideSteps}>
        {GUIDE.map(({ text, picture, finger }) => (
          <li key={text}>
            <div className={css.guide}>
              <Front picture={picture} color="#ff8270" shape={shape} label={text} />
              {finger && <Hand className={css.finger} size={26} strokeWidth={2.4} aria-hidden="true" />}
            </div>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}

// ---------------------------------------------------------------- Il confronto

type Entry = ChallengeEntryDto<BalanceMove>

function Comparison({ results }: { results: VisibleResults<BalanceData, BalanceMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const clips = useMemo(
    () => new Map(entries.flatMap((e): [string, Clip][] => (e.move ? [[e.player.id, clipOf(data, e.move)]] : []))),
    [entries, data],
  )
  // Quanti ms di filmato sono passati; null: fermo sulla caduta.
  const [played, setPlayed] = useState<number | null>(null)
  const playing = played !== null
  const length = Math.max(1, ...shown.map((e) => clips.get(e.player.id)!.frames.length)) * CLIP_GAP * TICK_MS

  useEffect(() => {
    if (!playing) return
    const from = Date.now()
    let id = requestAnimationFrame(function tick() {
      const ms = Date.now() - from
      setPlayed(ms < length ? ms : null)
      if (ms < length) id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [playing, length])

  return (
    <>
      <section className={card.section} aria-label="Gli ultimi passi">
        <h3>Gli ultimi passi</h3>
        <div className={css.side}>
          {shown.map((entry) => {
            const { frames, end } = clips.get(entry.player.id)!
            const at = played === null ? frames.length - 1 : Math.min(frames.length - 1, Math.floor(played / TICK_MS / CLIP_GAP))
            return (
              <figure key={entry.player.id}>
                <div className={css.small}>
                  <Front
                    picture={frames[at]!}
                    color={colorOf(entry)}
                    shape={entry.player.avatar.shape}
                    label={`La fine della camminata di ${nameOf(entry)}`}
                  />
                </div>
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                  <span>{metresText(end)}</span>
                </figcaption>
              </figure>
            )
          })}
        </div>
        <Button variant="secondary" onClick={() => setPlayed(0)} disabled={playing}>
          {playing ? 'Guarda…' : 'Rivedi gli ultimi passi'}
        </Button>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'punto' : 'punti' })}
        detail={(entry: Entry) => {
          const clip = clips.get(entry.player.id)
          return clip ? extrasText(clip) : ''
        }}
      />
    </>
  )
}

export const balanceClient: ClientGame<BalanceData, BalanceMove, BalanceData, BalanceMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  tiebreakNote: 'A parità di punti vince chi era un passo più avanti.',
}
