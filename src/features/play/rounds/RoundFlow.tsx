import { useEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import { play } from '../../../audio/engine.ts'
import { Avatar } from '../../../components/Avatar.tsx'
import { Button, ButtonLink } from '../../../components/Button.tsx'
import { FormError } from '../../../components/FormError.tsx'
import { AVATAR_FILL } from '../../../styles/theme.ts'
import { useCurrentUser } from '../../auth/currentUser.ts'
import type { PracticeProps, TimedPlayProps } from '../games/types.ts'
import practice from '../PracticePage.module.css'
import results from '../ResultsPage.module.css'
import styles from './RoundFlow.module.css'

/*
 * I pezzi comuni dei giochi a turni (dal terzo minigioco in poi): la fila dei turni in alto, il turno in gioco,
 * il risultato del turno appena finito, il pulsante per andare avanti. Ogni gioco mette solo il suo turno.
 */

/** Un turno finito: quello che si è visto e la mossa mandata (null = tempo finito senza mossa). */
export type DoneRound<View, Move> = { view: View; move: Move | null }
/** Il turno in gioco e quando finisce il suo tempo, in ora del telefono. */
export type CurrentRound<View> = { view: View; limitMs: number; endsAt: number }

export type RoundPlayProps<View, Move> = {
  current: CurrentRound<View>
  /** Quale turno è, da 0. */
  round: number
  pending: boolean
  error?: string
  /** Il colore del proprio avatar. */
  color: string
  /** Manda la mossa del turno. Il gioco la chiama una volta sola, dopo aver fatto vedere com'è andata. */
  onMove: (move: Move | null) => void
}

export type RoundRevealProps<View, Move> = { done: DoneRound<View, Move>; round: number; color: string }

export type RoundGame<View, Move> = {
  /** Il nome del turno nella fila in alto: "Passaggio 1". */
  stepLabel: (round: number) => string
  /** Com'è andato un turno finito, sotto il suo nome: "scarto 0,12". */
  stepDetail: (done: DoneRound<View, Move>, round: number) => string
  Play: ComponentType<RoundPlayProps<View, Move>>
  Reveal: ComponentType<RoundRevealProps<View, Move>>
  /** "Prossimo passaggio". */
  nextLabel: string
  /**
   * Solo nei giochi senza fine: true se il turno finito ha chiuso la partita (il primo errore).
   * In alto, al posto della fila dei turni, c'è "Livello N".
   */
  over?: (done: DoneRound<View, Move>) => boolean
  /** Niente fila dei turni in alto: nei giochi da un turno solo il posto serve alla scena. */
  bare?: boolean
  /** Nei giochi senza fine, il punteggio fatto fin qui accanto al livello: "12 premi". */
  sofar?: (done: DoneRound<View, Move>[]) => string
}

type FlowProps<View, Move> = {
  game: RoundGame<View, Move>
  total: number
  done: DoneRound<View, Move>[]
  current: CurrentRound<View> | null
  color: string
  onNext: () => void
  onMove: (move: Move | null) => void
  pending?: boolean
  error?: string
  forfeit?: boolean
  /** La partita è chiusa (lo dice il server): nei giochi senza fine anche prima dell'ultimo turno. */
  ended?: boolean
  end: ReactNode
}

/** Un turno alla volta: si gioca, si vede com'è andata, si va avanti solo toccando il pulsante. */
export function RoundFlow<View, Move>({
  game,
  total,
  done,
  current,
  color,
  onNext,
  onMove,
  pending = false,
  error,
  forfeit = false,
  ended = false,
  end,
}: FlowProps<View, Move>) {
  const index = current ? done.length : Math.max(0, done.length - 1)
  const last = done.at(-1)
  const finished = forfeit || ended || (!current && (done.length === total || (!!last && !!game.over?.(last))))
  const { Play, Reveal } = game
  return (
    <div className={styles.game}>
      {game.bare ? null : game.over ? (
        <p className={styles.level}>
          <span>Livello {index + 1}</span>
          {game.sofar && <span className={styles.levelScore}>{game.sofar(done)}</span>}
        </p>
      ) : (
        <ol className={styles.steps} style={{ gridTemplateColumns: `repeat(${total}, 1fr)` }} aria-label="I turni della partita">
          {Array.from({ length: total }, (_, i) => {
            const past = done[i]
            return (
              <li
                key={i}
                className={i === index && !finished ? styles.now : past ? styles.done : undefined}
                aria-current={i === index ? 'step' : undefined}
              >
                <span>{game.stepLabel(i)}</span>
                {past && <span className={styles.stepDetail}>{game.stepDetail(past, i)}</span>}
              </li>
            )
          })}
        </ol>
      )}

      {forfeit ? (
        <p className={styles.lost} role="alert">
          Il tempo è finito senza risposta: questo tentativo è perso.
        </p>
      ) : current ? (
        <Play key={index} current={current} round={index} pending={pending} error={error} color={color} onMove={onMove} />
      ) : (
        done[index] && <Reveal key={index} done={done[index]} round={index} color={color} />
      )}

      {finished
        ? end
        : !current && (
            <Button onClick={onNext} disabled={pending}>
              {game.nextLabel}
            </Button>
          )}
      {!current && <FormError message={error} />}
    </div>
  )
}

/**
 * Manda la mossa una volta sola: allo zero (con quella che c'è) o quando il gioco ha finito.
 * Se l'invio non va a buon fine si può riprovare. Il timer dello zero non si annulla mai prima dell'invio.
 */
export function useRoundSender<Move>(onMove: (move: Move | null) => void, endsAt: number, error?: string) {
  const latest = useRef<Move | null>(null)
  const sent = useRef(false)
  /** Il gioco ha già finito da solo: il suono di com'è andata l'ha già fatto lui. */
  const settled = useRef(false)
  const send = (move: Move | null) => {
    if (sent.current) return
    sent.current = true
    onMove(move)
  }
  const sendRef = useRef(send)
  sendRef.current = send
  useEffect(() => {
    if (error) sent.current = false
  }, [error])
  useEffect(() => {
    const timer = setTimeout(
      () => {
        if (!sent.current && !settled.current) play('game.over')
        sendRef.current(latest.current)
      },
      Math.max(0, endsAt - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [endsAt])
  return {
    /** La mossa da mandare se scade il tempo. */
    latest,
    /** Manda subito. */
    send: (move: Move | null) => sendRef.current(move),
    /** Manda dopo una pausa, per far vedere l'ultima animazione. */
    sendAfter: (move: Move | null, ms: number) => {
      latest.current = move
      settled.current = true
      setTimeout(() => sendRef.current(move), ms)
    },
    sent,
  }
}

/** La partita ufficiale di un gioco a turni: turni e tempo li dà il server. */
export function makeTimed<View, Move>(game: RoundGame<View, Move>) {
  return function Timed({ attempt, color, pending, error, onNext, onMove, end }: TimedPlayProps<View, Move>) {
    const { current: now } = attempt
    // Il tempo che resta arriva dal server: si conta da quando è arrivata la risposta, con l'orologio del telefono.
    const current = useMemo<CurrentRound<View> | null>(
      () => now && { view: now.view, limitMs: now.limitMs, endsAt: Date.now() + now.remainingMs },
      [now],
    )
    return (
      <RoundFlow
        game={game}
        total={attempt.total}
        done={attempt.done}
        current={current}
        color={color}
        pending={pending}
        error={error}
        forfeit={attempt.forfeit}
        ended={attempt.finished}
        onNext={onNext}
        onMove={onMove}
        end={end}
      />
    )
  }
}

export type LocalRounds<Data, View, Move> = {
  generate: () => Data
  view: (data: Data, round: number) => View
  /** Il tempo di ogni turno: a volte dipende dai dati. */
  limitsMs: (data: Data) => readonly number[]
  /** Il titolo alla fine della prova. */
  outcome: (done: DoneRound<View, Move>[]) => string
  /** "Riprova con altri lampi". */
  retryLabel: string
  /** Per i giochi da un turno solo: la parte facile da usare nella prova (fuori dalla sala prove). */
  firstLevel?: (data: Data) => Data
}

/**
 * La prova libera di un gioco a turni, tutta sul telefono: solo il primo turno,
 * oppure tutti nella sala prove. I dati cambiano a ogni giro, così la sfida del giorno resta segreta.
 */
export function makePractice<Data, View, Move>(game: RoundGame<View, Move>, local: LocalRounds<Data, View, Move>) {
  return function Practice({ color, home, homeLabel = 'Vai alla sfida di oggi', full = false }: PracticeProps) {
    const make = () => (full || !local.firstLevel ? local.generate() : local.firstLevel(local.generate()))
    const [data, setData] = useState(make)
    const total = full ? local.limitsMs(data).length : 1
    const startOf = (d: Data, i: number): CurrentRound<View> => {
      const limitMs = local.limitsMs(d)[i]!
      return { view: local.view(d, i), limitMs, endsAt: Date.now() + limitMs }
    }
    const [current, setCurrent] = useState<CurrentRound<View> | null>(() => startOf(data, 0))
    const [done, setDone] = useState<DoneRound<View, Move>[]>([])
    const [attempt, setAttempt] = useState(1)

    // Mentre si guarda com'è andata si prepara il livello dopo: toccando "avanti" è già pronto.
    useEffect(() => {
      if (current || !done.length || done.length >= total) return
      const id = setTimeout(() => local.view(data, done.length), 400)
      return () => clearTimeout(id)
    }, [current, done.length, total, data])

    const restart = () => {
      const fresh = make()
      setData(fresh)
      setDone([])
      setCurrent(startOf(fresh, 0))
      setAttempt((n) => n + 1)
    }

    const end = (
      <div className={practice.outcome} role="status">
        <h2>{local.outcome(done)}</h2>
        <ButtonLink to={home} replace>
          {homeLabel}
        </ButtonLink>
        {/* La prova del giorno è una sola: si ripete solo nella sala prove. */}
        {full && (
          <Button variant="secondary" onClick={restart}>
            {local.retryLabel}
          </Button>
        )}
      </div>
    )

    return (
      <RoundFlow
        key={attempt}
        game={game}
        total={total}
        done={done}
        current={current}
        color={color}
        onNext={() => setCurrent(startOf(data, done.length))}
        onMove={(move) => {
          if (!current) return
          setDone([...done, { view: current.view, move }])
          setCurrent(null)
        }}
        end={end}
      />
    )
  }
}

const SAME_COLOR = '#ffffff'

/** Io e l'amico scelto per il confronto, ognuno con il suo colore (mai due uguali). */
export function useRivals<Move>(entries: ChallengeEntryDto<Move>[]) {
  const me = useCurrentUser()
  const mine = entries.find((e) => e.player.id === me.id)
  const [chosenId, setChosenId] = useState<string | null>(null)
  const rival = entries.find((e) => e.player.id === chosenId) ?? entries.find((e) => e !== mine && e.move)
  const shown = [mine, rival].filter((e): e is ChallengeEntryDto<Move> => !!e?.move)
  const myColor = mine && AVATAR_FILL[mine.player.avatar.color]
  const colorOf = (entry: ChallengeEntryDto<Move>) => {
    const fill = AVATAR_FILL[entry.player.avatar.color]
    return entry !== mine && fill === myColor ? SAME_COLOR : fill
  }
  const nameOf = (entry: ChallengeEntryDto<Move>) => (entry === mine ? 'Tu' : entry.player.name)
  return { mine, rival, shown, colorOf, nameOf, choose: setChosenId }
}

type ListProps<Move> = {
  entries: ChallengeEntryDto<Move>[]
  rivals: ReturnType<typeof useRivals<Move>>
  /** Il numero grande a destra e la sua unità: "12" "luci". */
  score: (entry: ChallengeEntryDto<Move>) => { value: string; unit: string }
  /** La riga piccola sotto i punti: "serie più lunga 4". */
  detail: (entry: ChallengeEntryDto<Move>) => string
}

/** La classifica dei risultati: toccando un amico lo si sceglie per il confronto. */
export function EntryList<Move>({ entries, rivals, score, detail }: ListProps<Move>) {
  const { mine, rival, shown, colorOf, nameOf, choose } = rivals
  return (
    <ol className={results.list}>
      {entries.map((entry) => {
        const isMine = entry === mine
        const color = shown.includes(entry) ? colorOf(entry) : undefined
        const { value, unit } = score(entry)
        return (
          <li key={entry.player.id}>
            <button
              type="button"
              className={results.entry}
              style={color ? { boxShadow: `inset 0 0 0 4px ${color}, 0 0 0 2px #1d1445` } : undefined}
              disabled={isMine || !entry.move}
              aria-pressed={isMine ? undefined : entry === rival}
              onClick={() => choose(entry.player.id)}
            >
              <span className={results.position}>{entry.position}</span>
              <Avatar avatar={entry.player.avatar} size={44} />
              <span>
                <span className={results.name}>{nameOf(entry)}</span>
                <span className={results.detail}>
                  <span>
                    +{entry.points} {entry.points === 1 ? 'gettone' : 'gettoni'}
                  </span>
                  <span>{entry.forfeit ? 'ha abbandonato' : detail(entry)}</span>
                </span>
              </span>
              <span className={styles.score}>
                {entry.forfeit ? (
                  <span className={styles.lostScore}>persa</span>
                ) : (
                  <>
                    <span className={results.score}>{value}</span>
                    <span className={styles.unit}>{unit}</span>
                  </>
                )}
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}

/** Il pallino colorato davanti al nome di chi si confronta. */
export const Who = ({ color, name }: { color: string; name: string }) => (
  <span className={styles.who}>
    <i style={{ background: color }} />
    <span>{name}</span>
  </span>
)
