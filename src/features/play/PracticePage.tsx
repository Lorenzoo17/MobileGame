import { useState } from 'react'
import { GAMES } from '../../../shared/games.ts'
import { useStartPractice, useToday } from '../../api/hooks.ts'
import { GameMusic } from '../../audio/GameMusic.tsx'
import { ButtonLink } from '../../components/Button.tsx'
import cards from '../../components/Card.module.css'
import { BackBar, LoadError, Loading, Page } from '../../components/Page.tsx'
import { AVATAR_FILL } from '../../styles/theme.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { knowsGame, retryGame, useClientGame } from './games/registry.ts'
import { GameIntro, UnknownGame } from './GameIntro.tsx'

/** La prova del gioco di oggi: una sola al giorno, senza gettoni. Si gioca tutta sul telefono. */
export function PracticePage() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const { data: today, error } = useToday(group.id)
  const start = useStartPractice(group.id)
  const [ready, setReady] = useState(false)
  const home = `/gruppi/${group.id}`
  const info = today?.game ?? (error ? GAMES.traghetto : undefined)
  const { game, error: codeError } = useClientGame(info?.id)

  if (!info) return <Loading />
  if (!knowsGame(info.id)) return <UnknownGame backTo={home} />
  if (!game) {
    return (
      <Page>
        <BackBar to={home} label="Torna al gruppo" title={info.name} />
        {codeError ? <LoadError error={codeError} onRetry={retryGame} /> : <Loading />}
      </Page>
    )
  }

  // Usata la prova, qui non c'è più niente da provare: resta la sfida vera.
  if (!ready && today && !today.practice) {
    return (
      <Page>
        <BackBar to={home} label="Torna al gruppo" title={info.name} />
        <section className={cards.section}>
          <h1>Prova già fatta</h1>
          <p>Ce n’è una sola al giorno. Adesso tocca alla sfida vera!</p>
          <ButtonLink to={today.attempts.left > 0 || today.attempts.open ? `${home}/sfide/${today.date}/gioca` : home} replace>
            {today.attempts.left > 0 || today.attempts.open ? 'Vai alla sfida' : 'Torna al gruppo'}
          </ButtonLink>
        </section>
      </Page>
    )
  }

  if (!ready) {
    return (
      <GameIntro
        game={info}
        backTo={home}
        eyebrow="Prova"
        headline="Hai una sola prova"
        attempts={{ left: 1, max: 1 }}
        stakes="Serve a capire il gioco: non dà gettoni e non toglie tentativi."
        startLabel="Inizia la prova"
        onStart={() => start.mutate(undefined, { onSuccess: () => setReady(true) })}
        pending={start.isPending}
        error={start.error?.message}
        Guide={game.Guide}
      />
    )
  }

  return (
    <Page fill>
      <BackBar to={home} label="Torna al gruppo" title="Prova" sound />
      <GameMusic game={info.id} />
      <game.Practice color={AVATAR_FILL[me.avatar.color]} home={home} />
    </Page>
  )
}
