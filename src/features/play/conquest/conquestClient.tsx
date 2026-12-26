import { Hand, Heart } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import {
  begin,
  CONQUEST_LIMIT_MS,
  countConquest,
  floorOf,
  generateConquestData,
  GOAL,
  HEARTS,
  LAND,
  MAX_LETTERS,
  POINTS,
  REST,
  step,
  TICK_MS,
  wayOf,
  WIDE,
  CELL,
  COLS,
  FREE,
  written,
  type ConquestData,
  type ConquestMove,
  type Happening,
  type Spot,
  type World,
} from '../../../../shared/conquest.ts'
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
import type { Film, Finder } from './ArenaScene.tsx'
import { CLIP_GAP, clipOf, type Clip } from './clip.ts'
import css from './conquestClient.module.css'
import { lookOf } from './look.ts'
import { Plan, type Picture } from './Plan.tsx'

const loadScene = () => import('./ArenaScene.tsx')
const ArenaScene = lazy(loadScene)

/** Finiti i cuori si resta un attimo a guardare. */
const END_PAUSE_MS = 1_300
const NO_MOVE: ConquestMove = { turns: '' }

const pointsText = GAME_WORDS.conquista.score
const pointsOf = (data: ConquestData, move: ConquestMove | null) => countConquest(data, move ?? NO_MOVE)?.score ?? 0

// ---------------------------------------------------------------- Il dito

/** Quanto deve spostarsi il dito per contare, in punti; e quanto lontano può restare il punto da cui si misura. */
const [NUDGE, LEASH] = [9, 34]
/** Dopo un taglio, o in un'arena nuova, il dito che trascina ancora non conta per un attimo: così non si riparte per sbaglio. */
const STILL_MS = 450
/** Ogni quanti scatti si può cambiare direzione; verso la fine dello spazio per i comandi, più di rado. */
const gapFor = (letters: number) => (letters > MAX_LETTERS - 1_500 ? 30 : 4)

const KEYS: Record<string, Spot> = {
  ArrowLeft: [-1, 0],
  a: [-1, 0],
  ArrowRight: [1, 0],
  d: [1, 0],
  ArrowUp: [0, -1],
  w: [0, -1],
  ArrowDown: [0, 1],
  s: [0, 1],
}

// ---------------------------------------------------------------- La partita

/** Una scritta che spunta sulla pista e vola via. */
type Pop = { id: number; text: string; kind: 'punti' | 'taglio'; left: number; top: number }

type Hud = { points: number; hearts: number; arena: number; done: number; pause: boolean }
/** Il traguardo dell'arena, da 0 a 1; a pezzetti, così la pagina non si ridisegna a ogni scatto. */
const hudOf = (w: World): Hud => ({
  points: w.points,
  hearts: w.hearts,
  arena: w.arena,
  done: Math.min(1, Math.round((w.owned / w.total / GOAL) * 100) / 100),
  pause: w.pause > 0,
})
const sameHud = (a: Hud, b: Hud) =>
  a.points === b.points && a.hearts === b.hearts && a.arena === b.arena && a.done === b.done && a.pause === b.pause

function sounds(news: Happening, w: World) {
  const pan = (w.x / WIDE - 0.5) * 0.8
  if (news.what === 'fuori') play('conquest.out', { pan })
  else if (news.what === 'taglio') play('conquest.cut', { pan })
  else if (news.what === 'carica') play('conquest.aim')
  else if (news.what === 'arena') play('conquest.arena', { after: 260 })
  else {
    play('conquest.claim', { pan, n: Math.min(9, Math.round(news.share * 40)) })
    if (news.coins) play('conquest.coin', { pan, n: news.coins, after: 130 })
    if (news.cages) play('conquest.cage', { pan, after: 200 })
  }
}

function filmOf(world: World): Film {
  return { world, was: { x: world.x, y: world.y, foes: world.foes.map(({ x, y }) => [x, y]) }, part: 1, path: [], broken: null }
}

const HUD_ROOM = 104
const THUMB_ROOM = 14

function Play({ current, error, color, onMove }: RoundPlayProps<ConquestData, ConquestMove>) {
  const data = current.view
  const me = useCurrentUser()
  const sender = useRoundSender<ConquestMove>(onMove, current.endsAt, error)
  /** Quello che la scena legge a ogni fotogramma: così si muove tutto senza ridisegnare la pagina. */
  const film = useRef<Film>(null!)
  film.current ??= filmOf(begin(data))
  const finder = useRef<Finder | null>(null)
  /** Il comando che aspetta il prossimo scatto. */
  const wanted = useRef<number | null>(null)
  const held = useRef<{ id: number; x: number; y: number; still: number } | null>(null)
  const [hud, setHud] = useState(() => hudOf(film.current.world))
  const [pops, setPops] = useState<Pop[]>([])
  const [moved, setMoved] = useState(false)
  const [end, setEnd] = useState(false)
  /** Si parte quando la pista si vede, non mentre si sta ancora caricando. */
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const ready = useCallback(() => setStartedAt((known) => known ?? Date.now()), [])

  useEffect(() => {
    sender.latest.current ??= NO_MOVE
    if (startedAt === null) return
    const f = film.current
    const w = f.world
    let turns = ''
    let last = 0
    let over = false
    let count = 0
    const pop = (text: string, kind: Pop['kind'], x: number, y: number) => {
      const [left, top] = finder.current?.(x, y) ?? [0.5, 0.5]
      const it = { id: ++count, text, kind, left: Math.max(0.16, Math.min(0.84, left)), top: Math.max(0.2, top) }
      setPops((all) => [...all.slice(-4), it])
    }
    const calmDown = () => {
      wanted.current = null
      if (held.current) held.current.still = Date.now() + STILL_MS
    }
    let id = requestAnimationFrame(function tick() {
      const due = (Date.now() - startedAt) / TICK_MS
      while (!over && w.tick + 1 <= due) {
        let command: number | null = null
        if (wanted.current !== null && !w.pause && (w.tick - last >= gapFor(turns.length) || !turns) && turns.length < MAX_LETTERS - 40) {
          command = wanted.current
          wanted.current = null
          const useless = command === REST ? w.resting || !w.moving : w.moving && !w.resting && command === w.want
          if (useless) command = null
          else {
            turns = written(turns, w.tick - last, command)
            last = w.tick
            if (command !== REST) setMoved(true)
            sender.latest.current = { turns }
          }
        }
        const { arena } = w
        f.was = { x: w.x, y: w.y, foes: w.foes.map(({ x, y }) => [x, y]) }
        step(data, w, command)
        for (const news of w.news) {
          sounds(news, w)
          if (news.what === 'fuori') f.path = [f.was.x, f.was.y]
          if (news.what === 'taglio') {
            f.broken = { path: f.path, at: performance.now() }
            f.path = []
            pop('Zac!', 'taglio', news.x, news.y)
            calmDown()
          }
          if (news.what === 'presa') {
            f.path = []
            if (news.points) pop(`+${news.points}${news.times > 1 ? ` (×${news.times})` : ''}`, 'punti', w.x, w.y - 1)
          }
        }
        if (w.arena !== arena || w.news.some((n) => n.what === 'taglio')) {
          // Si è stati spostati di colpo: niente scivolata dal posto di prima.
          f.was = { x: w.x, y: w.y, foes: w.foes.map(({ x, y }) => [x, y]) }
          if (w.arena !== arena) calmDown()
        }
        if (!w.home) f.path.push(w.x, w.y)
        if (w.over) {
          over = true
          setEnd(true)
          play('game.over', { after: 500 })
          sender.sendAfter({ turns }, END_PAUSE_MS)
        }
      }
      f.part = over ? 1 : Math.max(0, Math.min(1, due - w.tick))
      const next = hudOf(w)
      setHud((known) => (sameHud(known, next) ? known : next))
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [data, startedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const down = new Map<string, Spot>()
    const key = (event: KeyboardEvent) => {
      const name = event.key.length === 1 ? event.key.toLowerCase() : event.key
      const way = KEYS[name]
      if (!way || event.repeat) return
      event.preventDefault()
      if (event.type === 'keydown') down.set(name, way)
      else down.delete(name)
      const [dx, dy] = [...down.values()].reduce(([x, y], [a, b]) => [x + a, y + b], [0, 0] as Spot)
      wanted.current = dx || dy ? wayOf(dx, dy) : REST
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
    }
  }, [])

  const touch = (event: PointerEvent<HTMLDivElement>) => {
    // Così il dito si segue anche se esce dallo schermo di gioco.
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Un dito già sparito: non importa.
    }
    held.current = { id: event.pointerId, x: event.clientX, y: event.clientY, still: 0 }
  }
  /** Conta verso dove si trascina, non dove: il punto di partenza segue il dito, come un guinzaglio corto. */
  const slide = (event: PointerEvent<HTMLDivElement>) => {
    const { current: mine } = held
    if (mine?.id !== event.pointerId) return
    const [dx, dy] = [event.clientX - mine.x, event.clientY - mine.y]
    const far = Math.hypot(dx, dy)
    if (Date.now() < mine.still) {
      mine.x = event.clientX
      mine.y = event.clientY
      return
    }
    if (far < NUDGE) return
    wanted.current = wayOf(dx, dy)
    if (far > LEASH) {
      mine.x = event.clientX - (dx / far) * LEASH
      mine.y = event.clientY - (dy / far) * LEASH
    }
  }
  /** Senza dito si va avanti dritti, e ci si ferma appena si è a casa. */
  const lift = (event: PointerEvent<HTMLDivElement>) => {
    if (held.current?.id !== event.pointerId) return
    held.current = null
    if (film.current.world.moving) wanted.current = REST
  }

  const look = lookOf(hud.arena)
  return (
    <div
      className={css.play}
      style={{ '--sky': look.sky[0], '--low': look.sky[1], '--cloud': look.cloud } as CSSProperties}
      onPointerDown={touch}
      onPointerMove={slide}
      onPointerUp={lift}
      onPointerCancel={lift}
      onLostPointerCapture={lift}
    >
      <Clouds />
      <div className={css.scene} role="img" aria-label={`Arena ${hud.arena + 1}, ${pointsText(hud.points)}`}>
        <Suspense fallback={null}>
          <ArenaScene
            data={data}
            film={film}
            finder={finder}
            onReady={ready}
            top={HUD_ROOM}
            bottom={THUMB_ROOM}
            color={color}
            shape={me.avatar.shape}
          />
        </Suspense>
      </div>
      {pops.map(({ id, text, kind, left, top }) => (
        <p
          key={id}
          className={kind === 'taglio' ? `${css.pop} ${css.ouch}` : css.pop}
          style={{ left: `${left * 100}%`, top: `${top * 100}%` }}
          onAnimationEnd={() => setPops((all) => all.filter((p) => p.id !== id))}
        >
          {text}
        </p>
      ))}
      <div className={css.top}>
        <div className={css.sign}>
          <span>
            <b className={css.count}>{hud.points}</b> {hud.points === 1 ? 'punto' : 'punti'}
          </span>
          <span className={css.hearts} role="img" aria-label={`${hud.hearts} cuori su ${HEARTS}`}>
            {Array.from({ length: HEARTS }, (_, i) => (
              <Heart key={i} size={20} strokeWidth={2.6} className={i < hud.hearts ? '' : css.lost} />
            ))}
          </span>
        </div>
        <div className={css.goal}>
          <span>Arena {hud.arena + 1}</span>
          <span className={css.bar}>
            <span style={{ transform: `scaleX(${hud.pause ? 1 : hud.done})`, background: color }} />
          </span>
          <span className={css.share}>{Math.round((hud.pause ? 1 : hud.done) * 100)}%</span>
        </div>
        <FormError message={error} />
      </div>
      {(end || hud.pause) && (
        <p className={css.shout}>
          {end ? (hud.hearts ? 'Tempo scaduto!' : 'Cuori finiti!') : 'Arena conquistata!'}
          {!end && <small>+{POINTS.arena} punti</small>}
        </p>
      )}
      <p className={moved || end ? `${css.hint} ${css.gone}` : css.hint} aria-hidden="true">
        <Hand size={24} strokeWidth={2.4} />
        Trascina il dito
      </p>
    </div>
  )
}

/** Le nuvole sotto alla piattaforma: passano piano. */
const Clouds = () => (
  <svg className={css.clouds} viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    {[
      [40, 90, 1.2],
      [330, 210, 0.9],
      [20, 430, 1],
      [370, 560, 1.3],
      [90, 740, 1.5],
    ].map(([x, y, s]) => (
      <g key={y} transform={`translate(${x} ${y}) scale(${s})`}>
        <path d="M-60 22a24 24 0 0 1 8-46 34 34 0 0 1 62-10 28 28 0 0 1 44 20 20 20 0 0 1 2 36z" />
      </g>
    ))}
  </svg>
)

// ---------------------------------------------------------------- Le partite già fatte

const arenaText = ({ arena }: World) => `fino all’arena ${arena + 1}`

function Reveal({ done, color }: RoundRevealProps<ConquestData, ConquestMove>) {
  const me = useCurrentUser()
  const { frames, end } = useMemo(() => clipOf(done.view, done.move ?? NO_MOVE), [done])
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <div className={css.small} style={{ background: lookOf(end.arena).sky[1] }}>
        <Plan picture={frames.at(-1)!} color={color} shape={me.avatar.shape} label="Come è finita l’ultima arena" />
      </div>
      <p className={card.title}>{end.hearts <= 0 ? 'Cuori finiti!' : 'Fine della partita!'}</p>
      <p>
        <span className={card.big}>{pointsText(end.points)}</span> <span className={card.soft}>{arenaText(end)}</span>
      </p>
    </div>
  )
}

const conquestRounds: RoundGame<ConquestData, ConquestMove> = {
  bare: true,
  stepLabel: () => 'Partita',
  stepDetail: ({ view, move }) => pointsText(pointsOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(conquestRounds)

const Practice = makePractice<ConquestData, ConquestData, ConquestMove>(conquestRounds, {
  generate: () => generateConquestData(),
  view: (data) => data,
  limitsMs: () => [CONQUEST_LIMIT_MS],
  outcome: ([done]) => pointsText(done ? pointsOf(done.view, done.move) : 0),
  retryLabel: 'Riprova con altre arene',
})

// ---------------------------------------------------------------- Lo schemino

/** Un angolo di pista con il territorio in basso. */
const [VIEW_X, VIEW_Y, VIEW_SIDE] = [2.4, 6.4, 6.4]
const lessonCells = (land: (x: number, y: number) => boolean) =>
  floorOf(0).map((cell, i) => (cell === FREE && land(((i % COLS) + 0.5) * CELL, (Math.floor(i / COLS) + 0.5) * CELL) ? LAND : cell))
const HOME = lessonCells((_x, y) => y > 11)
const TAKEN = lessonCells((x, y) => y > 11 || (x > 3.4 && x < 7.6 && y > 7.6))
const LOOP: Spot[] = [
  [3.6, 11],
  [3.6, 7.8],
  [7.4, 7.8],
  [7.4, 9.4],
]
const GUIDE: { text: string; picture: Partial<Picture>; finger?: boolean }[] = [
  { text: 'Esci e gira', picture: { hero: [7.4, 9.4], path: LOOP, coins: [[5.5, 9.4]] }, finger: true },
  { text: 'È tuo!', picture: { cells: TAKEN, hero: [7.1, 11.7] } },
  {
    text: 'Attento!',
    picture: { hero: [7.4, 9.4], path: LOOP, broken: [5.4, 7.9], foes: [{ kind: 'pallina', x: 5.1, y: 8.7, vx: 0.4, vy: 1 }] },
  },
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
              <Plan
                picture={{ arena: 0, cells: HOME, hero: [6, 12], path: [], foes: [], coins: [], stars: [], ...picture }}
                view={[VIEW_X, VIEW_Y, VIEW_SIDE, VIEW_SIDE]}
                color="#ff8270"
                shape={shape}
                label={text}
              />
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

type Entry = ChallengeEntryDto<ConquestMove>

function Comparison({ results }: { results: VisibleResults<ConquestData, ConquestMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const clips = useMemo(
    () => new Map(entries.flatMap((e): [string, Clip][] => (e.move ? [[e.player.id, clipOf(data, e.move)]] : []))),
    [entries, data],
  )
  // Quanti ms di filmato sono passati; null: fermo sulla fine.
  const [played, setPlayed] = useState<number | null>(null)
  const playing = played !== null
  const length = Math.max(...shown.map((e) => clips.get(e.player.id)!.frames.length), 1) * CLIP_GAP * TICK_MS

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

  const pictureOf = ({ frames }: Clip, shape: AvatarShape, color: string, label: string) => {
    const at = played === null ? frames.length - 1 : Math.min(frames.length - 1, Math.floor(played / TICK_MS / CLIP_GAP))
    const picture = frames[at]!
    return (
      <div className={css.small} style={{ background: lookOf(picture.arena).sky[1] }}>
        <Plan picture={picture} color={color} shape={shape} label={label} />
      </div>
    )
  }

  return (
    <>
      <section className={card.section} aria-label="Gli ultimi secondi">
        <h3>Gli ultimi secondi</h3>
        <div className={css.side}>
          {shown.map((entry) => {
            const clip = clips.get(entry.player.id)!
            return (
              <figure key={entry.player.id}>
                {pictureOf(clip, entry.player.avatar.shape, colorOf(entry), `La fine della partita di ${nameOf(entry)}`)}
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                  <span>{arenaText(clip.end)}</span>
                </figcaption>
              </figure>
            )
          })}
        </div>
        <Button variant="secondary" onClick={() => setPlayed(0)} disabled={playing}>
          {playing ? 'Guarda…' : 'Rivedi gli ultimi secondi'}
        </Button>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'punto' : 'punti' })}
        detail={(entry: Entry) => {
          const clip = clips.get(entry.player.id)
          return clip ? arenaText(clip.end) : ''
        }}
      />
    </>
  )
}

export const conquestClient: ClientGame<ConquestData, ConquestMove, ConquestData, ConquestMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  tiebreakNote: 'A parità di punti si è pari merito.',
}
