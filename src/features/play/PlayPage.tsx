import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useChallenge, useSubmitMove } from '../../api/hooks.ts'
import { ApiError } from '../../api/http.ts'
import { LeaveGuard } from '../../components/LeaveGuard.tsx'
import { BackBar, LoadError, Loading, Page } from '../../components/Page.tsx'
import { AVATAR_FILL } from '../../styles/theme.ts'
import { useCurrentUser } from '../auth/RequireUser.tsx'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { FerryGame } from './ferry/FerryGame.tsx'
import { GameIntro } from './GameIntro.tsx'

/** La partita ufficiale: prima le regole, un solo invio, poi si passa al confronto. */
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

  const send = (route: string[]) =>
    submit.mutate(
      { route },
      {
        onSuccess: showResults,
        // Per esempio se la mossa era arrivata ma la risposta si è persa.
        onError: (e) => {
          if (e instanceof ApiError && e.code === 'ALREADY_PLAYED') showResults()
        },
      },
    )

  if (challenge && !ready) {
    return (
      <GameIntro
        game={challenge.game}
        backTo={home}
        stakes="È la sfida di oggi: hai un solo invio."
        startLabel="Inizia la sfida"
        onStart={() => setReady(true)}
      />
    )
  }

  return (
    <Page fill>
      <BackBar to={home} label="Torna al gruppo" title={challenge?.game.name} />
      {challenge && (
        <FerryGame
          map={challenge.map}
          boatColor={AVATAR_FILL[me.avatar.color]}
          submitLabel={(passengers) => `Consegna ${passengers} passeggeri`}
          validHint="Rotta valida. Hai un solo invio."
          pending={submit.isPending}
          error={submit.error?.message}
          onSubmit={send}
          onStarted={setStarted}
        />
      )}
      {!challenge && (error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />)}
      <LeaveGuard
        when={started && !submit.isPending}
        except={resultsPath}
        title="Uscire dalla partita?"
        text="La rotta disegnata si perde, ma non hai ancora consegnato: puoi rigiocare fino a mezzanotte."
      />
    </Page>
  )
}
