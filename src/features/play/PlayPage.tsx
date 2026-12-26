import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import type { ChallengeDto } from '../../../shared/api.ts'
import { useAttempt, useAttemptStep, useChallenge, useSubmitMove } from '../../api/hooks.ts'
import { ApiError } from '../../api/http.ts'
import { GameMusic } from '../../audio/GameMusic.tsx'
import { Button } from '../../components/Button.tsx'
import { LeaveGuard } from '../../components/LeaveGuard.tsx'
import { BackBar, LoadError, Loading, Page } from '../../components/Page.tsx'
import { AVATAR_FILL } from '../../styles/theme.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { knowsGame, retryGame, useClientGame, type AnyClientGame } from './games/registry.ts'
import { GameIntro, UnknownGame } from './GameIntro.tsx'

/** La partita ufficiale, uguale per ogni gioco: prima le regole, un solo invio, poi il confronto. */
export function PlayPage() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const { day = '' } = useParams()
  const navigate = useNavigate()
  const { data: challenge, error, refetch } = useChallenge(group.id, day)
  const submit = useSubmitMove(group.id, day)
  const [ready, setReady] = useState(false)
  const [started, setStarted] = useState(false)

  const home = `/gruppi/${group.id}`
  const resultsPath = `${home}/sfide/${day}`
  const showResults = () => navigate(resultsPath, { replace: true })
  const { game, error: codeError } = useClientGame(challenge?.game.id)

  const send = (move: unknown) =>
    submit.mutate(move, {
      onSuccess: showResults,
      // Per esempio se la mossa era arrivata ma la risposta si è persa.
      onError: (e) => {
        if (e instanceof ApiError && e.code === 'ALREADY_PLAYED') showResults()
      },
    })

  if (challenge && !knowsGame(challenge.game.id)) return <UnknownGame backTo={home} />
  if (!challenge || !game) {
    return (
      <Page>
        <BackBar to={home} label="Torna al gruppo" title={challenge?.game.name} />
        {error && !challenge ? (
          <LoadError error={error} onRetry={() => void refetch()} />
        ) : codeError ? (
          <LoadError error={codeError} onRetry={retryGame} />
        ) : (
          <Loading />
        )}
      </Page>
    )
  }
  if (game.Timed) return <TimedPlay challenge={challenge} game={game} home={home} resultsPath={resultsPath} />
  if (!ready) {
    return (
      <GameIntro
        game={challenge.game}
        backTo={home}
        stakes="Sfida di oggi: un solo invio."
        startLabel="Inizia la sfida"
        onStart={() => setReady(true)}
        Guide={game.Guide}
      />
    )
  }

  return (
    <Page fill>
      <BackBar to={home} label="Torna al gruppo" title={challenge.game.name} sound />
      <GameMusic game={challenge.game.id} />
      {game.Play && challenge.data !== null && (
        <game.Play
          data={challenge.data}
          color={AVATAR_FILL[me.avatar.color]}
          pending={submit.isPending}
          error={submit.error?.message}
          onSubmit={send}
          onStarted={setStarted}
        />
      )}
      <LeaveGuard
        when={started && !submit.isPending}
        except={resultsPath}
        title="Uscire dalla partita?"
        text="Quello che hai fatto si perde, ma non hai ancora consegnato: puoi rigiocare fino a mezzanotte."
      />
    </Page>
  )
}

/**
 * I giochi a tempo: un turno alla volta, con il tempo contato dal server.
 * Chi ricarica riprende da dove era (il tempo intanto è andato avanti); chi esce e non torna perde la sfida.
 */
function TimedPlay({
  challenge,
  game,
  home,
  resultsPath,
}: {
  challenge: ChallengeDto
  game: AnyClientGame
  home: string
  resultsPath: string
}) {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const navigate = useNavigate()
  const { data: attempt, error, refetch } = useAttempt(group.id, challenge.date, true)
  const step = useAttemptStep(group.id, challenge.date)
  const showResults = () => navigate(resultsPath, { replace: true })

  // Una partita già finita (per esempio riaprendo la pagina) porta dritti ai risultati.
  const finishedAtStart = useRef<boolean | null>(null)
  if (attempt && finishedAtStart.current === null) finishedAtStart.current = attempt.finished
  useEffect(() => {
    if (finishedAtStart.current) navigate(resultsPath, { replace: true })
  }, [attempt, navigate, resultsPath])

  if (!attempt) {
    return (
      <Page>
        <BackBar to={home} label="Torna al gruppo" title={challenge.game.name} />
        {error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />}
      </Page>
    )
  }

  const started = attempt.done.length > 0 || attempt.current !== null
  if (!started && !attempt.finished) {
    return (
      <GameIntro
        game={challenge.game}
        backTo={home}
        stakes="Un solo tentativo: se esci, la perdi."
        startLabel="Inizia la sfida"
        onStart={() => step.mutate({ kind: 'next' })}
        Guide={game.Guide}
      />
    )
  }

  const Timed = game.Timed!
  return (
    <Page fill>
      <BackBar to={home} label="Torna al gruppo" title={challenge.game.name} sound />
      {!finishedAtStart.current && <GameMusic game={challenge.game.id} />}
      <Timed
        attempt={attempt}
        color={AVATAR_FILL[me.avatar.color]}
        pending={step.isPending}
        error={step.error?.message}
        onNext={() => step.mutate({ kind: 'next' })}
        onMove={(move) => step.mutate({ kind: 'move', move })}
        end={<Button onClick={showResults}>Vedi i risultati</Button>}
      />
      <LeaveGuard
        when={!attempt.finished}
        except={resultsPath}
        title="Uscire dalla sfida?"
        text="Il tempo continua a correre anche se esci: se non torni prima che finisca, la sfida è persa e vale zero punti."
      />
    </Page>
  )
}
