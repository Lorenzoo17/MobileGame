import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import type { ChallengeDto, MyResultDto } from '../../../shared/api.ts'
import { MAX_ATTEMPTS } from '../../../shared/api.ts'
import { useAttempt, useAttemptStep, useChallenge, useSubmitMove, useToday } from '../../api/hooks.ts'
import { ApiError } from '../../api/http.ts'
import { GameMusic } from '../../audio/GameMusic.tsx'
import { Button } from '../../components/Button.tsx'
import { LeaveGuard } from '../../components/LeaveGuard.tsx'
import { BackBar, LoadError, Loading, Page } from '../../components/Page.tsx'
import { AVATAR_FILL } from '../../styles/theme.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { ticketNumber } from './DayTicket.tsx'
import { knowsGame, retryGame, useClientGame, type AnyClientGame } from './games/registry.ts'
import { scoreText } from './games/words.ts'
import { GameIntro, UnknownGame } from './GameIntro.tsx'

/** La partita ufficiale, uguale per ogni gioco: prima i tentativi e le regole, poi il gioco, poi il confronto. */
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
  const showResults = () => navigate(resultsPath, { replace: true, viewTransition: true })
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
        eyebrow="Sfida di oggi"
        corner={ticketNumber(day)}
        headline="Hai un solo tentativo"
        attempts={{ left: 1, max: 1 }}
        stakes="Quando consegni, vale."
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

/** Cosa c'è in palio, detto prima di cominciare. */
function stakesOf(gameId: string, number: number, mine: MyResultDto | null | undefined) {
  if (number === 1) return 'Vale il migliore. Chi esce a metà lo perde.'
  if (!mine || mine.forfeit) return 'Il primo è andato perso: questa è l’ultima occasione.'
  return `Finora: ${scoreText(gameId, mine.score)}, ${mine.points} ${mine.points === 1 ? 'gettone' : 'gettoni'}. Se fai meglio, vale questo.`
}

/**
 * I giochi a tempo: un turno alla volta, con il tempo contato dal server.
 * Prima di ogni tentativo si vede quanti ne restano. Chi ricarica riprende da dove era (il tempo intanto è
 * andato avanti); chi esce e non torna perde il tentativo.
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
  const { data: today } = useToday(group.id)
  const showResults = () => navigate(resultsPath, { replace: true, viewTransition: true })
  /** Il tentativo giocato da qui: finito quello, la pagina resta sul risultato invece di proporne un altro. */
  const [playing, setPlaying] = useState<number | null>(null)

  const going = !!attempt && !attempt.finished && (attempt.done.length > 0 || attempt.current !== null)
  const here = !!attempt && (going || attempt.number === playing)
  /** Il prossimo da cominciare: quello dopo l'ultimo finito, o il primo. */
  const next = attempt ? (attempt.finished ? attempt.number + 1 : attempt.number) : 1
  // Finiti i tentativi (per esempio riaprendo la pagina) si va dritti ai risultati.
  const over = !!attempt?.finished && attempt.left === 0 && !here
  useEffect(() => {
    if (over) navigate(resultsPath, { replace: true, viewTransition: true })
  }, [over, navigate, resultsPath])

  if (!attempt || over) {
    return (
      <Page>
        <BackBar to={home} label="Torna al gruppo" title={challenge.game.name} />
        {error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />}
      </Page>
    )
  }

  if (!here) {
    const left = attempt.left
    return (
      <GameIntro
        game={challenge.game}
        backTo={home}
        eyebrow="Sfida di oggi"
        corner={ticketNumber(challenge.date)}
        headline={left === 1 ? 'Ti resta 1 tentativo' : `Ti restano ${left} tentativi`}
        attempts={{ left, max: MAX_ATTEMPTS }}
        stakes={stakesOf(challenge.game.id, next, today?.mine)}
        startLabel={next === 1 ? 'Inizia la partita' : 'Inizia il secondo tentativo'}
        onStart={() => step.mutate({ kind: 'next', number: next }, { onSuccess: () => setPlaying(next) })}
        pending={step.isPending}
        error={step.error?.message}
        Guide={game.Guide}
      />
    )
  }

  const Timed = game.Timed!
  return (
    <Page fill>
      <BackBar to={home} label="Torna al gruppo" title={challenge.game.name} sound />
      <GameMusic game={challenge.game.id} />
      <Timed
        attempt={attempt}
        color={AVATAR_FILL[me.avatar.color]}
        pending={step.isPending}
        error={step.error?.message}
        onNext={() => step.mutate({ kind: 'next', number: attempt.number })}
        onMove={(move) => step.mutate({ kind: 'move', move })}
        end={<Button onClick={showResults}>Vedi i risultati</Button>}
      />
      <LeaveGuard
        when={!attempt.finished}
        except={resultsPath}
        title="Uscire dalla partita?"
        text="Il tempo continua a correre anche se esci: se non torni prima che finisca, questo tentativo è perso."
      />
    </Page>
  )
}
