import { ChartLine, CircleHelp, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useLocation, useParams } from 'react-router'
import type { ChallengeEntryDto, ChallengeResultsDto, MyAttemptsDto } from '../../../shared/api.ts'
import { useChallengeResults, useToday } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { ButtonLink } from '../../components/Button.tsx'
import cards from '../../components/Card.module.css'
import { Coins } from '../../components/Coin.tsx'
import { BackBar, BottomActions, LoadError, Loading, Page } from '../../components/Page.tsx'
import { Segmented } from '../../components/Segmented.tsx'
import { formatDay, formatLongDay, formatMissing } from '../../lib/format.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { DayTicket, ticketNumber } from './DayTicket.tsx'
import { knowsGame, retryGame, useClientGame, type AnyClientGame } from './games/registry.ts'
import { precisionText, scoreText, wordsOf } from './games/words.ts'
import { UnknownGame } from './GameIntro.tsx'
import { PointsSheet } from './PointsSheet.tsx'
import styles from './ResultsPage.module.css'
import { StandingsList } from './StandingsList.tsx'

const tiebreakNote = ({ tiebreakNote: note }: AnyClientGame, data: unknown) => (typeof note === 'string' ? note : note(data))

/** Una delle due partite della giornata: i suoi dati, il suo massimo e chi ha dato lì il suo meglio. */
type Match = { number: number; data: unknown; bestScore: number | null; entries: ChallengeEntryDto[] }

/** Le partite da confrontare: quella di ogni tentativo da cui viene almeno un risultato, se la si può vedere. */
function matchesOf({ data, bestScore, second, entries }: ChallengeResultsDto): Match[] {
  const of = (number: number) => entries.filter((e) => e.attempt === number)
  return [
    ...(data === null ? [] : [{ number: 1, data, bestScore, entries: of(1) }]),
    ...(second === null ? [] : [{ number: 2, data: second.data, bestScore: second.bestScore, entries: of(2) }]),
  ].filter((m) => m.entries.length > 0)
}

function noteFor(
  { closed, season, waiting, game: { id } }: ChallengeResultsDto,
  { bestScore, data }: Pick<Match, 'bestScore' | 'data'>,
  game: AnyClientGame,
  myId: string,
): string {
  const best = bestScore === null ? '' : (game.bestNote?.(bestScore, data) ?? `Il massimo era ${scoreText(id, bestScore)}.`)
  const notes = [
    best,
    !closed && waiting.length > 0 && `Oggi ${formatMissing(waiting, myId)}.`,
    closed && season === 'previous' && 'I gettoni contano per la classifica del mese scorso.',
  ]
  return notes.filter(Boolean).join(' ')
}

/** I tentativi di oggi, con quello che vale in evidenza. */
function Tries({ attempts, counts }: { attempts: MyAttemptsDto; counts: number }) {
  if (attempts.done.length < 2) return null
  return (
    <ul className={styles.tries} aria-label="I tuoi tentativi">
      {attempts.done.map(({ number, accuracy, forfeit }) => (
        <li key={number} className={number === counts ? `${styles.try} ${styles.best}` : styles.try}>
          {number}° tentativo
          <strong>{forfeit ? 'perso' : `${accuracy}%`}</strong>
          {number === counts && <span>vale questo</span>}
        </li>
      ))}
    </ul>
  )
}

/** Il proprio risultato sul biglietto: il personaggio, il posto e i gettoni guadagnati. */
function MyTicket({ mine, results, attempts }: { mine: ChallengeEntryDto; results: ChallengeResultsDto; attempts?: MyAttemptsDto }) {
  const [explaining, setExplaining] = useState(false)
  const { game, date, entries } = results
  return (
    <DayTicket
      eyebrow={attempts ? 'Sfida di oggi' : formatLongDay(date)}
      corner={ticketNumber(date)}
      title={game.name}
      top={
        <div className={styles.hero}>
          <Avatar avatar={mine.player.avatar} size={96} />
          <h1>{mine.accuracy === 100 ? 'Perfetto!' : `${mine.position}° posto su ${entries.length}`}</h1>
          <Coins value={mine.points} size={44} plus className={styles.won} />
        </div>
      }
    >
      <p>
        {mine.forfeit
          ? 'Partita abbandonata: zero gettoni.'
          : `Nel gioco: ${scoreText(game.id, mine.score)} · ${precisionText(mine.accuracy)}`}
      </p>
      {attempts && <Tries attempts={attempts} counts={mine.attempt} />}
      <button type="button" className={styles.explain} onClick={() => setExplaining(true)}>
        Come si calcola?
        <CircleHelp size={20} strokeWidth={2.4} aria-hidden="true" />
      </button>
      {explaining && <PointsSheet entry={mine} results={results} onClose={() => setExplaining(false)} />}
    </DayTicket>
  )
}

/** Le mosse una accanto all'altra. Se i risultati vengono da partite diverse si sceglie quale guardare. */
function Matches({ results, game }: { results: ChallengeResultsDto; game: AnyClientGame }) {
  const me = useCurrentUser()
  const matches = matchesOf(results)
  const mine = results.entries.find((e) => e.player.id === me.id)
  const [chosen, setChosen] = useState<number | null>(null)
  const match = matches.find((m) => m.number === (chosen ?? mine?.attempt)) ?? matches[0]
  if (!match)
    return (
      <p className={styles.note}>
        {results.entries.length > 0 ? 'Le mosse degli altri si vedono dopo che hai giocato.' : 'Non ha ancora giocato nessuno.'}
      </p>
    )
  const tie = new Set(match.entries.map((e) => e.score)).size < match.entries.length
  return (
    <section className={styles.matches} aria-labelledby="confronto">
      <h2 id="confronto">Le {wordsOf(results.game.id)?.moves ?? 'partite'} a confronto</h2>
      {matches.length > 1 && (
        <Segmented
          label="Quale partita"
          value={String(match.number)}
          options={matches.map((m) => ({ value: String(m.number), label: `${m.number}ª partita` }))}
          onChange={(value) => setChosen(Number(value))}
        />
      )}
      <p className={styles.note}>{noteFor(results, match, game, me.id)}</p>
      <game.Comparison key={match.number} results={{ ...results, data: match.data, bestScore: match.bestScore, entries: match.entries }} />
      {tie && <p className={styles.note}>{tiebreakNote(game, match.data)}</p>}
    </section>
  )
}

function backOf(state: unknown, home: string): string | null {
  const back = (state as { back?: unknown } | null)?.back
  return typeof back === 'string' && back.startsWith(`${home}/classifica`) ? back : null
}

export function ResultsPage() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const { day = '' } = useParams()
  const { data: results, error, refetch } = useChallengeResults(group.id, day)
  const home = `/gruppi/${group.id}`
  // Dal calendario si torna alla classifica; si accetta solo un indirizzo di questo gruppo.
  const from: unknown = useLocation().state
  const back = backOf(from, home)
  const { game, error: codeError } = useClientGame(results?.game.id)
  const { data: today } = useToday(group.id)
  const attempts = today?.date === day ? today.attempts : undefined
  const mine = results?.entries.find((e) => e.player.id === me.id)
  /** Risultati di tutte e due le partite: la classifica intera sta in una scheda, il confronto è diviso. */
  const split = !!results && new Set(results.entries.map((e) => e.attempt)).size > 1

  if (results && !knowsGame(results.game.id)) return <UnknownGame backTo={home} id={results.game.id} />

  return (
    <Page>
      <BackBar to={back ?? home} label={back ? 'Torna alla stagione' : 'Torna al gruppo'} title={results?.game.name} />
      {results && game && (
        <>
          {mine ? (
            <MyTicket mine={mine} results={results} attempts={attempts} />
          ) : (
            <header>
              <h1>{attempts ? 'La sfida di oggi' : formatDay(day)}</h1>
              {!attempts && <p className={styles.note}>Quel giorno non hai giocato.</p>}
            </header>
          )}
          {mine && attempts && attempts.left > 0 && (
            <ButtonLink to={`${home}/sfide/${day}/gioca`} replace>
              <RotateCcw size={21} strokeWidth={2.75} aria-hidden="true" />
              Fai il secondo tentativo
            </ButtonLink>
          )}
          {split && (
            <section className={cards.section} aria-labelledby="giornata">
              <h2 id="giornata">Classifica del giorno</h2>
              <StandingsList results={results} />
            </section>
          )}
          <Matches results={results} game={game} />
          <BottomActions>
            {results.season === 'previous' ? (
              <ButtonLink to={`${home}/classifica?stagione=precedente`} variant="secondary">
                <ChartLine size={22} strokeWidth={2.5} aria-hidden="true" />
                Vai alla stagione scorsa
              </ButtonLink>
            ) : (
              <ButtonLink to={`${home}/classifica`} variant="secondary">
                <ChartLine size={22} strokeWidth={2.5} aria-hidden="true" />
                Vai alla stagione
              </ButtonLink>
            )}
          </BottomActions>
        </>
      )}
      {!results && error ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : codeError ? (
        <LoadError error={codeError} onRetry={retryGame} />
      ) : (
        !game && <Loading />
      )}
    </Page>
  )
}
