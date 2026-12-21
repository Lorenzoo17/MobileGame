import { useState } from 'react'
import { GAMES } from '../../../shared/games.ts'
import { useToday } from '../../api/hooks.ts'
import { GameMusic } from '../../audio/GameMusic.tsx'
import { BackBar, Loading, Page } from '../../components/Page.tsx'
import { AVATAR_FILL } from '../../styles/theme.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { clientGame } from './games/registry.ts'
import { GameIntro, UnknownGame } from './GameIntro.tsx'

/** Prova libera del gioco di oggi: si ripete quanto si vuole e non passa dal server. */
export function PracticePage() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const { data: today, error } = useToday(group.id)
  const [ready, setReady] = useState(false)
  const home = `/gruppi/${group.id}`

  if (!today && !error) return <Loading />
  const info = today?.game ?? GAMES.traghetto
  const game = clientGame(info.id)
  if (!game) return <UnknownGame backTo={home} />

  if (!ready) {
    return (
      <GameIntro
        game={info}
        backTo={home}
        stakes="Prova libera: non dà punti."
        startLabel="Inizia la prova"
        onStart={() => setReady(true)}
      />
    )
  }

  return (
    <Page fill>
      <BackBar to={home} label="Torna al gruppo" title="Prova libera" sound />
      <GameMusic game={info.id} />
      <game.Practice color={AVATAR_FILL[me.avatar.color]} home={home} />
    </Page>
  )
}
