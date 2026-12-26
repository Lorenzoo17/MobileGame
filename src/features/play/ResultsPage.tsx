import { useLocation, useParams } from 'react-router'
import type { ChallengeResultsDto } from '../../../shared/api.ts'
import { useChallengeResults } from '../../api/hooks.ts'
import { ButtonLink } from '../../components/Button.tsx'
import { BackBar, BottomActions, LoadError, Loading, Page } from '../../components/Page.tsx'
import { formatDay, formatMissing } from '../../lib/format.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { knowsGame, retryGame, useClientGame, type AnyClientGame } from './games/registry.ts'
import { scoreText, wordsOf } from './games/words.ts'
import { UnknownGame } from './GameIntro.tsx'
import styles from './ResultsPage.module.css'

const tiebreakNote = ({ tiebreakNote: note }: AnyClientGame, data: unknown) => (typeof note === 'string' ? note : note(data))

function noteFor(
  { closed, season, bestScore, waiting, data, game: { id } }: ChallengeResultsDto,
  game: AnyClientGame,
  myId: string,
): string {
  const best = bestScore === null ? '' : (game.bestNote?.(bestScore, data) ?? `Il massimo era ${scoreText(id, bestScore)}.`)
  const notes = [
    best,
    !closed && `Oggi ${formatMissing(waiting, myId)}.`,
    closed && season === 'previous' && 'I punti contano per la classifica del mese scorso.',
  ]
  return notes.filter(Boolean).join(' ')
}

/** Subito dopo la partita il titolo dice com'è andata; per le sfide passate, di che giorno si parla. */
function titleFor({ closed, entries, game }: ChallengeResultsDto, myId: string, day: string): string {
  if (entries.find((e) => e.player.id === myId)?.accuracy === 100) {
    return closed ? `Perfetto, ${formatDay(day)}` : 'Perfetto!'
  }
  return closed ? `Le ${wordsOf(game.id)?.moves ?? 'partite'} di ${formatDay(day)}` : 'Consegnato!'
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

  if (results && !knowsGame(results.game.id)) return <UnknownGame backTo={home} id={results.game.id} />

  return (
    <Page>
      <BackBar to={back ?? home} label={back ? 'Torna alla classifica' : 'Torna al gruppo'} title={results?.game.name} />
      {results && game && (
        <>
          <header>
            <h1 className={styles.title}>{titleFor(results, me.id, day)}</h1>
            <p className={styles.note}>{noteFor(results, game, me.id)}</p>
          </header>
          {results.data === null ? (
            <p>Le mosse degli altri si vedono dopo che hai giocato.</p>
          ) : (
            <game.Comparison results={{ ...results, data: results.data }} />
          )}
          {results.data !== null && new Set(results.entries.map((e) => e.score)).size < results.entries.length && (
            <p>{tiebreakNote(game, results.data)}</p>
          )}
          <BottomActions>
            {results.season === 'previous' ? (
              <ButtonLink to={`${home}/classifica?stagione=precedente`} variant="secondary">
                Vedi la classifica del mese scorso
              </ButtonLink>
            ) : (
              <ButtonLink to={`${home}/classifica`} variant="secondary">
                Vedi la classifica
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
