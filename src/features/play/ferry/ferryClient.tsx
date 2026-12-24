import { Fuel } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import { bestScore, checkRoute, PRACTICE_MAP, type FerryMap, type FerryMove } from '../../../../shared/ferry.ts'
import { generateFerryMap } from '../../../../shared/ferryGenerator.ts'
import { accuracyOf } from '../../../../shared/games.ts'
import { Avatar } from '../../../components/Avatar.tsx'
import { Button, ButtonLink } from '../../../components/Button.tsx'
import { AVATAR_FILL } from '../../../styles/theme.ts'
import { useCurrentUser } from '../../auth/currentUser.ts'
import type { ClientGame, PlayProps, PracticeProps, VisibleResults } from '../games/types.ts'
import practice from '../PracticePage.module.css'
import styles from '../ResultsPage.module.css'
import { FerryBoard } from './FerryBoard.tsx'
import { FerryGame } from './FerryGame.tsx'
import { FerryGuide } from './FerryGuide.tsx'
import type { Voyage } from './FerryScene.tsx'

const describeScore = (passengers: number) => (passengers === 1 ? '1 passeggero' : `${passengers} passeggeri`)

function Play({ data, color, pending, error, onSubmit, onStarted }: PlayProps<FerryMap, FerryMove>) {
  return (
    <FerryGame
      map={data}
      boatColor={color}
      submitLabel={(passengers) => `Consegna ${describeScore(passengers)}`}
      validHint="Rotta valida. Hai un solo invio."
      pending={pending}
      error={error}
      onSubmit={(route) => onSubmit({ route })}
      onStarted={onStarted}
    />
  )
}

/** La prova libera usa una mappa piccola, sempre la stessa; la partita completa una mappa come quella della sfida. */
const practiceMap = (full: boolean) => (full ? generateFerryMap() : PRACTICE_MAP)

function Practice({ color, home, homeLabel = 'Vai alla sfida di oggi', full = false }: PracticeProps) {
  const [map, setMap] = useState(() => practiceMap(full))
  const best = useMemo(() => bestScore(map), [map])
  const [score, setScore] = useState<number | null>(null)
  const [attempt, setAttempt] = useState(1)

  const outcome = score === null ? undefined : (
    <div className={practice.outcome} role="status">
      <h2>
        {score === best
          ? 'Rotta perfetta!'
          : `${score} passeggeri su ${best}: precisione ${accuracyOf(score, best)}%`}
      </h2>
      <ButtonLink to={home} replace>
        {homeLabel}
      </ButtonLink>
      <Button
        variant="secondary"
        onClick={() => {
          setScore(null)
          setMap(practiceMap(full))
          setAttempt((n) => n + 1)
        }}
      >
        {full ? 'Riprova con un’altra mappa' : 'Riprova'}
      </Button>
    </div>
  )

  return (
    <FerryGame
      key={attempt}
      map={map}
      boatColor={color}
      submitLabel={() => 'Prova questa rotta'}
      validHint="Rotta valida. Puoi ancora cambiarla."
      onSubmit={(route) => setScore(checkRoute(map, route).passengers)}
      outcome={outcome}
    />
  )
}

type Entry = ChallengeEntryDto<FerryMove>

const SAME_COLOR = '#ffffff'
const routeOf = (entry?: Entry) => entry?.move?.route ?? null
const sameRoute = (a: Entry, b?: Entry) => routeOf(a)?.join() === routeOf(b)?.join()

/** Da confrontare per prima: la rotta migliore fra quelle diverse dalla mia. */
function firstRival(entries: Entry[], mine?: Entry) {
  const others = entries.filter((e) => e !== mine && routeOf(e))
  return others.find((e) => !sameRoute(e, mine)) ?? others[0]
}

function Comparison({ results }: { results: VisibleResults<FerryMap, FerryMove> }) {
  const me = useCurrentUser()
  const { entries, data: map } = results
  const mine = entries.find((e) => e.player.id === me.id)
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [replay, setReplay] = useState(1)
  const rival = entries.find((e) => e.player.id === chosenId) ?? firstRival(entries, mine)

  const voyages = useMemo(() => {
    const myColor = mine && AVATAR_FILL[mine.player.avatar.color]
    return [mine, rival].flatMap((entry): Voyage[] => {
      const route = routeOf(entry)
      if (!entry || !route) return []
      const fill = AVATAR_FILL[entry.player.avatar.color]
      // Due avatar possono avere lo stesso colore: le rotte no.
      return [{ id: entry.player.id, route, color: entry !== mine && fill === myColor ? SAME_COLOR : fill }]
    })
  }, [mine, rival])

  return (
    <>
      <FerryBoard key={`${rival?.player.id}-${replay}`} className={styles.board} map={map} voyages={voyages} replay />
      <div className={styles.center}>
        <Button variant="quiet" onClick={() => setReplay((n) => n + 1)}>
          Rivedi il viaggio
        </Button>
      </div>
      <ol className={styles.list}>
        {entries.map((entry) => {
          const isMine = entry === mine
          const routeColor = voyages.find((v) => v.id === entry.player.id)?.color
          return (
            <li key={entry.player.id}>
              <button
                type="button"
                className={styles.entry}
                // Come la rotta sulla mappa: colore pieno con il contorno scuro.
                style={routeColor ? { boxShadow: `inset 0 0 0 4px ${routeColor}, 0 0 0 2px #0b2c57` } : undefined}
                disabled={isMine || !routeOf(entry)}
                aria-pressed={isMine ? undefined : entry === rival}
                onClick={() => setChosenId(entry.player.id)}
              >
                <span className={styles.position}>{entry.position}</span>
                <Avatar avatar={entry.player.avatar} size={44} />
                <span>
                  <span className={styles.name}>{isMine ? 'Tu' : entry.player.name}</span>
                  <span className={styles.detail}>
                    <span>+{entry.points} punti</span>
                    <span className={styles.fuel}>
                      <Fuel size={16} strokeWidth={2.5} role="img" aria-label="Carburante avanzato:" />
                      {entry.tiebreak}
                    </span>
                  </span>
                </span>
                <span className={styles.score}>{entry.score}</span>
              </button>
            </li>
          )
        })}
      </ol>
    </>
  )
}

export const ferryClient: ClientGame<FerryMap, FerryMove> = {
  Play,
  Practice,
  Guide: FerryGuide,
  Comparison,
  describeScore,
  moveName: { one: 'rotta', many: 'rotte' },
  tiebreakNote: 'A parità di passeggeri sta davanti chi ha avanzato più carburante.',
}
