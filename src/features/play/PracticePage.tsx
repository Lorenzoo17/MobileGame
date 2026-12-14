import { useState } from 'react'
import { bestScore, checkRoute, pointsFor, PRACTICE_MAP } from '../../../shared/ferry.ts'
import { GAMES } from '../../../shared/games.ts'
import { Button, ButtonLink } from '../../components/Button.tsx'
import { BackBar, Page } from '../../components/Page.tsx'
import { AVATAR_FILL } from '../../styles/theme.ts'
import { useCurrentUser } from '../auth/RequireUser.tsx'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { FerryGame } from './ferry/FerryGame.tsx'
import { GameIntro } from './GameIntro.tsx'
import styles from './PracticePage.module.css'

const BEST = bestScore(PRACTICE_MAP)

/** Mappa fissa per imparare: si ripete quanto si vuole e non passa dal server. */
export function PracticePage() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const [ready, setReady] = useState(false)
  const [score, setScore] = useState<number | null>(null)
  const [attempt, setAttempt] = useState(1)
  const home = `/gruppi/${group.id}`

  if (!ready) {
    return (
      <GameIntro
        game={GAMES.traghetto}
        backTo={home}
        stakes="È una prova: riparti quante volte vuoi, non dà punti in classifica."
        startLabel="Inizia la prova"
        onStart={() => setReady(true)}
      />
    )
  }

  const outcome = score === null ? undefined : (
    <div className={styles.outcome} role="status">
      <h2>{score === BEST ? 'Rotta perfetta: 100 punti!' : `${score} passeggeri su ${BEST}: ${pointsFor(score, BEST)} punti`}</h2>
      <ButtonLink to={home} replace>
        Vai alla sfida di oggi
      </ButtonLink>
      <Button
        variant="secondary"
        onClick={() => {
          setScore(null)
          setAttempt((n) => n + 1)
        }}
      >
        Riprova
      </Button>
    </div>
  )

  return (
    <Page fill>
      <BackBar to={home} label="Torna al gruppo" title="Prova libera" />
      <FerryGame
        key={attempt}
        map={PRACTICE_MAP}
        boatColor={AVATAR_FILL[me.avatar.color]}
        submitLabel={() => 'Prova questa rotta'}
        validHint="Rotta valida. Puoi ancora cambiarla."
        onSubmit={(route) => setScore(checkRoute(PRACTICE_MAP, route).passengers)}
        outcome={outcome}
      />
    </Page>
  )
}
