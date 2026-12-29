import { useEffect, useLayoutEffect, useRef, useState, type ComponentType, type HTMLAttributes, type ReactNode } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import type { GameId } from '../../../../shared/games.ts'
import { clamp, TICK_MS, type QuickRules } from '../../../../shared/quick/common.ts'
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
import css from './Quick.module.css'

/*
 * Quello che hanno in comune i giochi veloci (shared/quick): la scena a tutto schermo con il cartello in alto e il
 * suggerimento in basso, il passo a scatti, la partita ufficiale, la prova, lo schemino e il confronto.
 * Ogni gioco, nel suo file, mette solo la sua scena e l'immagine di com'è finita.
 */

export const INK = '#1d1445'
export const YELLOW = '#ffd43b'
export const CORAL = '#ff5a5f'
export const MINT = '#4be0b0'

/** Quanto si guarda com'è andata prima di passare al risultato. */
const END_PAUSE_MS = 1_300

export type QuickPlayProps<Data, Move> = {
  data: Data
  /** Il colore e la sagoma del proprio personaggio. */
  color: string
  shape: AvatarShape
  /** Quando è cominciato il turno, in ora del telefono. */
  startedAt: number
  /** La partita fin qui: si manda questa se scade il tempo. */
  save: (move: Move) => void
  /** La partita è finita: si manda dopo una pausa. */
  finish: (move: Move) => void
  error?: string
}
export type QuickLastProps<Data, Move> = { data: Data; move: Move; color: string; shape: AvatarShape }

type Quick<Data, Move> = {
  id: GameId
  rules: QuickRules<Data, Move>
  Play: ComponentType<QuickPlayProps<Data, Move>>
  /** Com'è finita, in un riquadro largo e basso. */
  Last: ComponentType<QuickLastProps<Data, Move>>
  /** Il titolo del confronto: "Le torri". */
  title: string
  /** Una riga in più sotto il punteggio. */
  detail: (data: Data, move: Move) => string
  /** Tre disegni con due parole. */
  guide: { text: string; art: ReactNode }[]
  retry: string
  tiebreak: string
}

export function makeQuick<Data, Move>(quick: Quick<Data, Move>): ClientGame<Data, Move, Data, Move> {
  const { id, rules, Play, Last, title, detail } = quick
  const words = GAME_WORDS[id]
  const textOf = (data: Data, move: Move | null) => words.score(rules.count(data, move ?? rules.empty)?.score ?? 0)

  function Round({ current, error, color, onMove }: RoundPlayProps<Data, Move>) {
    const { shape } = useCurrentUser().avatar
    const sender = useRoundSender<Move>(onMove, current.endsAt, error)
    return (
      <Play
        data={current.view}
        color={color}
        shape={shape}
        startedAt={current.endsAt - current.limitMs}
        save={(move) => (sender.latest.current = move)}
        finish={(move) => sender.sendAfter(move, END_PAUSE_MS)}
        error={error}
      />
    )
  }

  function Reveal({ done: { view, move }, color }: RoundRevealProps<Data, Move>) {
    const { shape } = useCurrentUser().avatar
    return (
      <div className={`${card.result} ${css.reveal}`} role="status">
        <div className={css.last}>
          <Last data={view} move={move ?? rules.empty} color={color} shape={shape} />
        </div>
        <p>
          <span className={card.big}>{textOf(view, move)}</span>
        </p>
        <p className={card.soft}>{detail(view, move ?? rules.empty)}</p>
      </div>
    )
  }

  const rounds: RoundGame<Data, Move> = {
    bare: true,
    stepLabel: () => 'Partita',
    stepDetail: ({ view, move }) => textOf(view, move),
    Play: Round,
    Reveal,
    nextLabel: 'Avanti',
  }

  function Guide() {
    return (
      <figure className={card.guide}>
        <ol className={card.guideSteps}>
          {quick.guide.map(({ text, art }) => (
            <li key={text}>
              <svg viewBox="0 0 100 100" aria-hidden="true">
                {art}
              </svg>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </figure>
    )
  }

  function Comparison({ results: { entries, data } }: { results: VisibleResults<Data, Move> }) {
    const rivals = useRivals(entries)
    const { shown, colorOf, nameOf } = rivals
    return (
      <>
        <section className={card.section} aria-label={title}>
          <h3>{title}</h3>
          <div className={css.side}>
            {shown.map((entry) => (
              <figure key={entry.player.id}>
                <div className={css.last}>
                  <Last data={data} move={entry.move!} color={colorOf(entry)} shape={entry.player.avatar.shape} />
                </div>
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
        <EntryList
          entries={entries}
          rivals={rivals}
          score={(entry: ChallengeEntryDto<Move>) => {
            const [value = '', ...unit] = words.score(entry.score).split(' ')
            return { value, unit: unit.join(' ') }
          }}
          detail={(entry: ChallengeEntryDto<Move>) => (entry.move ? detail(data, entry.move) : '')}
        />
      </>
    )
  }

  return {
    Timed: makeTimed(rounds),
    Practice: makePractice<Data, Data, Move>(rounds, {
      generate: () => rules.generate(),
      view: (data) => data,
      limitsMs: () => [rules.limitMs],
      outcome: ([done]) => (done ? textOf(done.view, done.move) : ''),
      retryLabel: quick.retry,
    }),
    Guide,
    Comparison,
    tiebreakNote: quick.tiebreak,
  }
}

// ---------------------------------------------------------------- La scena

type StageProps = Omit<HTMLAttributes<HTMLDivElement>, 'children'> & {
  /** Il colore dello sfondo. */
  sky: string
  /** Il cartello in alto. */
  sign: ReactNode
  /** Il tempo che resta, come barra che si svuota: parte quando c'è. */
  clock?: number | null
  /** Quanto di quel tempo è già passato: per i giochi dove gli errori ne tolgono. */
  spent?: number
  /** Cosa fare, in basso: se ne va quando si è capito. */
  hint?: string | null
  /** Quanto più giù del bordo alto sta il suggerimento, quando in basso coprirebbe il gioco. */
  hintTop?: string
  /** La scritta grande di fine partita. */
  over?: string | null
  error?: string
  children: ReactNode
}
export function Stage({ sky, sign, clock, spent = 0, hint, hintTop, over, error, children, ...rest }: StageProps) {
  return (
    <div className={css.play} style={{ background: sky }} {...rest}>
      {children}
      <div className={css.top}>
        <p className={css.sign}>{sign}</p>
        {clock !== undefined && (
          <div className={css.clock} aria-hidden="true">
            <i
              key={`${clock}-${spent}`}
              style={clock ? { animationDuration: `${clock}ms`, animationDelay: `${-spent}ms` } : { animation: 'none' }}
            />
          </div>
        )}
        {over && <p className={css.over}>{over}</p>}
        <FormError message={error} />
      </div>
      {hint && !over && (
        <p className={css.hint} style={hintTop ? { top: hintTop, bottom: 'auto' } : undefined} aria-hidden="true">
          {hint}
        </p>
      )}
    </div>
  )
}
/** Il numero grande del cartello. */
export const Count = ({ children }: { children: ReactNode }) => <b className={css.count}>{children}</b>

/**
 * Il disegno di una scena: largo 100 e alto quanto serve a riempire lo schermo. Lo sfondo (back) è un disegno a parte
 * che resta fermo: così a ogni fotogramma il telefono ridisegna solo quello che si muove.
 */
export function Scene({
  label,
  back,
  children,
}: {
  label: string
  back?: (high: number) => ReactNode
  children?: (high: number) => ReactNode
}) {
  const ref = useRef<SVGSVGElement>(null)
  const [high, setHigh] = useState(170)
  useLayoutEffect(() => {
    const svg = ref.current
    if (!svg) return
    const measure = () => setHigh((100 * svg.clientHeight) / (svg.clientWidth || 1))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(svg)
    return () => observer.disconnect()
  }, [])
  const box = { viewBox: `0 0 100 ${high}`, preserveAspectRatio: 'xMidYMid slice' }
  return (
    <>
      <svg ref={ref} className={css.scene} {...box} aria-hidden="true">
        {back?.(high)}
      </svg>
      {children && (
        <svg className={`${css.scene} ${css.moving}`} {...box} role="img" aria-label={label}>
          {children(high)}
        </svg>
      )}
    </>
  )
}

const FLAGS = [YELLOW, CORAL, MINT, '#74ccff', '#ffa6d5']
/** Lo sfondo di tutti: una fila di bandierine e, in fondo, i tendoni della fiera e il prato. */
export function Fair({ high, tents, ground, floor = 24 }: { high: number; tents: string; ground: string; floor?: number }) {
  return (
    <>
      <path d="M-2 1Q50 16 102 1" fill="none" stroke={INK} strokeWidth=".6" opacity=".5" />
      {Array.from({ length: 11 }, (_, i) => {
        const x = 4 + i * 9.2
        const y = 1 + 30 * (x / 100) * (1 - x / 100)
        return <path key={i} d={`M${x - 3} ${y}h6l-3 6.4z`} fill={FLAGS[i % FLAGS.length]} />
      })}
      <g fill={tents} transform={`translate(0 ${high - floor})`}>
        <path d="M-4 2V-14L12-28 28-14V2zM30 2V-9L41-19 52-9V2zM60 2V-16L79-33 98-16V2z" />
        <path d="M11.4-34h1.2v7h-1.2zM40.4-24h1.2v6h-1.2zM78.4-39h1.2v7h-1.2z" />
      </g>
      <path d={`M0 ${high - floor}q50-5 100 0V${high + 2}H0z`} fill={ground} />
    </>
  )
}

/** La mano che fa vedere il gesto, negli schemini. */
export const Finger = ({ x, y, size = 1 }: { x: number; y: number; size?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <circle r="9" fill="#fff" opacity=".35" />
    <path
      d="M-4 0a4 4 0 0 1 8 0v12l9 2q5 1 4 7l-2 11H-5L-13 20q-2-4 2-5l7 3z"
      fill="#fff"
      stroke={INK}
      strokeWidth="2.6"
      strokeLinejoin="round"
    />
  </g>
)

// ---------------------------------------------------------------- Il tempo e i gesti

/**
 * Il passo dei giochi che si muovono: 60 scatti al secondo per tutti. step fa uno scatto (false: si è fermi);
 * draw disegna fra uno scatto e l'altro, da 0 a 1. Dopo un inceppo si riprende da dove si era, senza saltare avanti.
 */
export function useTicks(step: () => boolean, draw: (part: number, gapMs: number) => void) {
  const latest = useRef({ step, draw })
  latest.current = { step, draw }
  useEffect(() => {
    let seen = performance.now()
    let owed = 0
    let id = requestAnimationFrame(function tick() {
      const now = performance.now()
      const gap = Math.min(now - seen, 80)
      seen = now
      owed += gap / TICK_MS
      let moving = true
      while (moving && owed >= 1) {
        moving = latest.current.step()
        if (moving) owed--
      }
      if (!moving) owed = 1
      latest.current.draw(Math.min(1, owed), gap)
      if (!moving) owed = 0
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [])
}

/** I tasti, per chi prova dal computer. */
export function useKeys(keys: Record<string, () => void>) {
  const latest = useRef(keys)
  latest.current = keys
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const act = latest.current[event.key]
      if (!act) return
      event.preventDefault()
      if (!event.repeat) act()
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])
}

/** Tenere premuto e lasciare, con il dito o con la barra spaziatrice. */
export function useHold(onDown: () => void, onUp: () => void) {
  const latest = useRef({ onDown, onUp })
  latest.current = { onDown, onUp }
  const finger = useRef<number | null>(null)
  useKeys({ ' ': onDown })
  useEffect(() => {
    const up = (event: KeyboardEvent) => event.key === ' ' && latest.current.onUp()
    window.addEventListener('keyup', up)
    return () => window.removeEventListener('keyup', up)
  }, [])
  const end = (event: React.PointerEvent) => {
    if (finger.current !== event.pointerId) return
    finger.current = null
    latest.current.onUp()
  }
  return {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      if (finger.current !== null) return
      finger.current = event.pointerId
      event.currentTarget.setPointerCapture(event.pointerId)
      latest.current.onDown()
    },
    onPointerUp: end,
    onPointerCancel: end,
  }
}
/** Dove si è toccato, nelle unità della scena: larga 100, dall'alto in giù. */
export function spotOf(event: React.PointerEvent<HTMLElement>): [x: number, y: number] {
  const box = event.currentTarget.getBoundingClientRect()
  const unit = 100 / (box.width || 1)
  return [(event.clientX - box.left) * unit, (event.clientY - box.top) * unit]
}

/** Quanti punti di schermo per capire dove va una strisciata. */
const SWIPE_PX = 22
/**
 * Le strisciate: 0 su, 1 destra, 2 giù, 3 sinistra. Valgono appena si capisce la direzione, senza staccare il dito.
 * many: si può cambiare direzione continuando a strisciare.
 */
export function useSwipes(onSwipe: (dir: 0 | 1 | 2 | 3) => void, many = false) {
  const from = useRef<{ id: number; x: number; y: number } | null>(null)
  useKeys({ ArrowUp: () => onSwipe(0), ArrowRight: () => onSwipe(1), ArrowDown: () => onSwipe(2), ArrowLeft: () => onSwipe(3) })
  return {
    onPointerDown: (event: React.PointerEvent) => {
      from.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
    },
    onPointerMove: (event: React.PointerEvent) => {
      const start = from.current
      if (!start || start.id !== event.pointerId) return
      const [dx, dy] = [event.clientX - start.x, event.clientY - start.y]
      if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_PX) return
      from.current = many ? { id: event.pointerId, x: event.clientX, y: event.clientY } : null
      onSwipe(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0)
    },
  }
}

/** Il dito che trascina: quanto si è spostato da dove si è appoggiato, in parti della larghezza dello schermo. */
export function useDrag(onDrag: (dx: number, dy: number) => void) {
  const from = useRef<{ id: number; x: number; y: number } | null>(null)
  return {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      from.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
      event.currentTarget.setPointerCapture(event.pointerId)
      onDrag(0, 0)
    },
    onPointerMove: (event: React.PointerEvent<HTMLElement>) => {
      const last = from.current
      if (!last || last.id !== event.pointerId) return
      const wide = event.currentTarget.clientWidth || 1
      onDrag((event.clientX - last.x) / wide, (event.clientY - last.y) / wide)
      from.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
    },
  }
}

export const within = clamp
export const setAt = (node: SVGElement | null, transform: string) => node?.setAttribute('transform', transform)
