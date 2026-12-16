import { useMemo, useState } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  CAKE_NAMES,
  generateSliceData,
  portionName,
  SLICE_LIMITS_MS,
  sliceAccuracy,
  totalErrorOf,
  worstErrorOf,
  type Cake,
  type Cut,
  type SliceData,
  type SliceMove,
} from '../../../../shared/slice.ts'
import { Avatar } from '../../../components/Avatar.tsx'
import { Button, ButtonLink } from '../../../components/Button.tsx'
import { AVATAR_FILL } from '../../../styles/theme.ts'
import { useCurrentUser } from '../../auth/currentUser.ts'
import type { ClientGame, PracticeProps, TimedPlayProps, VisibleResults } from '../games/types.ts'
import practice from '../PracticePage.module.css'
import styles from '../ResultsPage.module.css'
import { CakeBoard, type CutLine } from './CakeBoard.tsx'
import { SliceGuide } from './SliceGuide.tsx'
import css from './sliceClient.module.css'
import { cutError, formatTenths, SliceGame, type CurrentCake, type DoneCake } from './SliceGame.tsx'

/** Dal punteggio allo scarto totale: "scarto 2,6", oppure "scarto zero" per tre fette perfette. */
const describeScore = (score: number) => {
  const total = totalErrorOf(score)
  return total === 0 ? 'scarto zero' : `scarto ${formatTenths(total)}`
}

/** La sfida ufficiale: i dolci e il tempo li dà il server, uno alla volta. */
function Timed({ attempt, color, pending, error, onNext, onMove, end }: TimedPlayProps<Cake, Cut>) {
  const { current: now } = attempt
  // Il tempo che resta arriva dal server: si conta da quando è arrivata la risposta, con l'orologio del telefono.
  const current = useMemo<CurrentCake | null>(
    () =>
      now && {
        cake: now.view,
        limitMs: now.limitMs,
        endsAt: Date.now() + now.remainingMs,
      },
    [now],
  )
  return (
    <SliceGame
      total={attempt.total}
      done={attempt.done.map((d) => ({ cake: d.view, cut: d.move }))}
      current={current}
      color={color}
      pending={pending}
      error={error}
      forfeit={attempt.forfeit}
      onNext={onNext}
      onMove={onMove}
      end={end}
    />
  )
}

const startOf = (data: SliceData, i: number): CurrentCake => ({
  cake: data.cakes[i]!,
  limitMs: SLICE_LIMITS_MS[i]!,
  endsAt: Date.now() + SLICE_LIMITS_MS[i]!,
})

/**
 * In prova i dolci cambiano a ogni giro: così la soluzione del giorno resta segreta. Il tempo c'è anche qui.
 * La prova libera usa solo il primo dolce: gli altri livelli si scoprono nella sfida vera (tutti solo nei giochi di prova).
 */
const practiceData = (full: boolean): SliceData => {
  const data = generateSliceData()
  return full ? data : { ...data, cakes: data.cakes.slice(0, 1) }
}

function Practice({ color, home, homeLabel = 'Vai alla sfida di oggi', full = false }: PracticeProps) {
  const [data, setData] = useState(() => practiceData(full))
  const [done, setDone] = useState<DoneCake[]>([])
  const [current, setCurrent] = useState<CurrentCake | null>(() => startOf(data, 0))
  const [attempt, setAttempt] = useState(1)
  const total = done.reduce((sum, d) => sum + cutError(d.cake, d.cut), 0)

  const restart = () => {
    const fresh = practiceData(full)
    setData(fresh)
    setDone([])
    setCurrent(startOf(fresh, 0))
    setAttempt((n) => n + 1)
  }

  const end = (
    <div className={practice.outcome} role="status">
      <h2>{total === 0 ? (data.cakes.length > 1 ? 'Tutte fette perfette!' : 'Fetta perfetta!') : `Scarto ${formatTenths(total)}: precisione ${sliceAccuracy(total, data.cakes.length)}%`}</h2>
      <ButtonLink to={home} replace>
        {homeLabel}
      </ButtonLink>
      <Button variant="secondary" onClick={restart}>
        {full ? 'Riprova con altri dolci' : "Riprova con un'altra torta"}
      </Button>
    </div>
  )

  return (
    <SliceGame
      key={attempt}
      total={data.cakes.length}
      done={done}
      current={current}
      color={color}
      onNext={() => setCurrent(startOf(data, done.length))}
      onMove={(cut) => {
        if (!current) return
        setDone([...done, { cake: current.cake, cut }])
        setCurrent(null)
      }}
      end={end}
    />
  )
}

type Entry = ChallengeEntryDto<SliceMove>
const SAME_COLOR = '#ffffff'

/** I tagli di due persone sovrapposti sugli stessi dolci; si sceglie con chi confrontarsi. */
function Comparison({ results }: { results: VisibleResults<SliceData, SliceMove> }) {
  const me = useCurrentUser()
  const { entries, data } = results
  const mine = entries.find((e) => e.player.id === me.id)
  const [chosenId, setChosenId] = useState<string | null>(null)
  const rival = entries.find((e) => e.player.id === chosenId) ?? entries.find((e) => e !== mine && e.move)
  const shown = [mine, rival].filter((e): e is Entry => !!e?.move)
  const myColor = mine && AVATAR_FILL[mine.player.avatar.color]
  const colorOf = (entry: Entry) => {
    const fill = AVATAR_FILL[entry.player.avatar.color]
    // Due avatar possono avere lo stesso colore: i tagli no.
    return entry !== mine && fill === myColor ? SAME_COLOR : fill
  }
  const cutOf = (entry: Entry, i: number) => entry.move?.cuts[i] ?? null

  return (
    <>
      <div className={css.cakes}>
        {data.cakes.map((cake, i) => {
          const lines: CutLine[] = shown.flatMap((e) => {
            const cut = cutOf(e, i)
            return cut ? [{ id: e.player.id, cut, color: colorOf(e) }] : []
          })
          return (
            <figure key={cake.kind} className={css.cake}>
              <CakeBoard cake={cake} lines={lines} label={`${CAKE_NAMES[cake.kind].name} con i tagli a confronto`} />
              <figcaption>
                <span className={css.what}>
                  {CAKE_NAMES[cake.kind].name}: {portionName(cake.portion)}
                </span>
                {shown.map((e) => (
                  <span key={e.player.id} className={css.who}>
                    <i style={{ background: colorOf(e) }} />
                    {e === mine ? 'Tu' : e.player.name} {formatTenths(cutError(cake, cutOf(e, i)))}
                  </span>
                ))}
              </figcaption>
            </figure>
          )
        })}
      </div>
      <ol className={styles.list}>
        {entries.map((entry) => {
          const isMine = entry === mine
          const color = shown.includes(entry) ? colorOf(entry) : undefined
          return (
            <li key={entry.player.id}>
              <button
                type="button"
                className={styles.entry}
                style={
                  color
                    ? {
                        boxShadow: `inset 0 0 0 4px ${color}, 0 0 0 2px #1d1445`,
                      }
                    : undefined
                }
                disabled={isMine || !entry.move}
                aria-pressed={isMine ? undefined : entry === rival}
                onClick={() => setChosenId(entry.player.id)}
              >
                <span className={styles.position}>{entry.position}</span>
                <Avatar avatar={entry.player.avatar} size={44} />
                <span>
                  <span className={styles.name}>{isMine ? 'Tu' : entry.player.name}</span>
                  <span className={styles.detail}>
                    <span>+{entry.points} punti</span>
                    {entry.forfeit ? (
                      <span>ha abbandonato</span>
                    ) : (
                      <span>taglio peggiore {formatTenths(worstErrorOf(entry.tiebreak))}</span>
                    )}
                  </span>
                </span>
                <span className={css.score}>
                  {entry.forfeit ? (
                    <span className={css.lost}>persa</span>
                  ) : (
                    <>
                      <span className={styles.score}>{formatTenths(totalErrorOf(entry.score))}</span>
                      <span className={css.unit}>scarto</span>
                    </>
                  )}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </>
  )
}

export const sliceClient: ClientGame<SliceData, SliceMove, Cake, Cut> = {
  Timed,
  Practice,
  Guide: SliceGuide,
  Comparison,
  describeScore,
  moveName: { one: 'fetta', many: 'fette' },
  tiebreakNote: 'A parità di scarto totale sta davanti chi ha sbagliato meno il taglio peggiore.',
}
