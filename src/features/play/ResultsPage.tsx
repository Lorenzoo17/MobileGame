import { Fuel } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useParams } from 'react-router'
import type { ChallengeEntryDto, ChallengeResultsDto } from '../../../shared/api.ts'
import { checkRoute } from '../../../shared/ferry.ts'
import { useChallengeResults } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Button, ButtonLink } from '../../components/Button.tsx'
import { BackBar, BottomActions, LoadError, Loading, Page } from '../../components/Page.tsx'
import { formatDay, formatMissing } from '../../lib/format.ts'
import { AVATAR_FILL } from '../../styles/theme.ts'
import { useCurrentUser } from '../auth/RequireUser.tsx'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { FerryBoard } from './ferry/FerryBoard.tsx'
import type { Voyage } from './ferry/FerryScene.tsx'
import styles from './ResultsPage.module.css'

const SAME_COLOR = '#ffffff'

const sameRoute = (a: ChallengeEntryDto, b?: ChallengeEntryDto) => a.route?.join() === b?.route?.join()

/** Da confrontare per prima: la rotta migliore fra quelle diverse dalla mia. */
function firstRival(entries: ChallengeEntryDto[], mine?: ChallengeEntryDto) {
  const others = entries.filter((e) => e !== mine && e.route)
  return others.find((e) => !sameRoute(e, mine)) ?? others[0]
}

function noteFor({ closed, season, bestScore, waiting }: ChallengeResultsDto, myId: string): string {
  const best = `Il massimo era ${bestScore} passeggeri, che valgono 100 punti.`
  if (!closed) return `${best} Oggi ${formatMissing(waiting, myId)}.`
  return season === 'current' ? best : `${best} I punti contano per la classifica di quella settimana, non per quella in corso.`
}

/** Subito dopo la partita il titolo dice com'è andata; per le sfide passate, di che giorno si parla. */
function titleFor({ closed, entries }: ChallengeResultsDto, myId: string, day: string): string {
  if (entries.find((e) => e.player.id === myId)?.points === 100) {
    return closed ? `Rotta perfetta, ${formatDay(day)}` : 'Rotta perfetta!'
  }
  return closed ? `Le rotte di ${formatDay(day)}` : 'Rotta consegnata'
}

function Comparison({ results }: { results: ChallengeResultsDto }) {
  const me = useCurrentUser()
  const { entries, map } = results
  const mine = entries.find((e) => e.player.id === me.id)
  const [chosenId, setChosenId] = useState<string | null>(null)
  const [replay, setReplay] = useState(1)
  const rival = entries.find((e) => e.player.id === chosenId) ?? firstRival(entries, mine)

  const hasTie = new Set(entries.map((e) => e.score)).size < entries.length

  const voyages = useMemo(() => {
    const myColor = mine && AVATAR_FILL[mine.player.avatar.color]
    return [mine, rival].flatMap((entry): Voyage[] => {
      if (!entry?.route) return []
      const fill = AVATAR_FILL[entry.player.avatar.color]
      // Due avatar possono avere lo stesso colore: le rotte no.
      return [{ id: entry.player.id, route: entry.route, color: entry !== mine && fill === myColor ? SAME_COLOR : fill }]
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
                disabled={isMine || !entry.route}
                aria-pressed={isMine ? undefined : entry === rival}
                onClick={() => setChosenId(entry.player.id)}
              >
                <span className={styles.position}>{entry.position}</span>
                <Avatar avatar={entry.player.avatar} size={44} />
                <span>
                  <span className={styles.name}>{isMine ? 'Tu' : entry.player.name}</span>
                  <span className={styles.detail}>
                    <span>{entry.points} punti</span>
                    {entry.route && (
                      <span className={styles.fuel}>
                        <Fuel size={16} strokeWidth={2.5} role="img" aria-label="Carburante avanzato:" />
                        {map.fuel - checkRoute(map, entry.route).fuelUsed}
                      </span>
                    )}
                  </span>
                </span>
                <span className={styles.score}>{entry.score}</span>
              </button>
            </li>
          )
        })}
      </ol>
      {hasTie && <p>A parità di passeggeri i punti sono uguali, ma sta davanti chi ha avanzato più carburante.</p>}
    </>
  )
}

export function ResultsPage() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const { day = '' } = useParams()
  const { data: results, error, refetch } = useChallengeResults(group.id, day)
  const home = `/gruppi/${group.id}`

  return (
    <Page>
      <BackBar to={home} label="Torna al gruppo" title={results?.game.name} />
      {results && (
        <>
          <header>
            <h1 className={styles.title}>{titleFor(results, me.id, day)}</h1>
            <p className={styles.note}>{noteFor(results, me.id)}</p>
          </header>
          <Comparison results={results} />
          <BottomActions>
            {results.season === 'previous' ? (
              <ButtonLink to={`${home}/classifica?stagione=precedente`} variant="secondary">
                Vedi la classifica di quella settimana
              </ButtonLink>
            ) : (
              <ButtonLink to={`${home}/classifica`} variant="secondary">
                Vedi la classifica
              </ButtonLink>
            )}
          </BottomActions>
        </>
      )}
      {!results && (error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />)}
    </Page>
  )
}
