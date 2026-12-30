import { useQueryClient } from '@tanstack/react-query'
import { Gamepad2, Play, RotateCcw } from 'lucide-react'
import { lazy, Suspense, useEffect } from 'react'
import type { TodayDto } from '../../../shared/api.ts'
import { useToday } from '../../api/hooks.ts'
import { ButtonLink } from '../../components/Button.tsx'
import { Coins } from '../../components/Coin.tsx'
import { LoadError, Loading } from '../../components/Page.tsx'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { BonusCard } from './BonusCard.tsx'
import { BossCard } from './BossCard.tsx'
import { Countdown } from './Countdown.tsx'
import { DayTicket, ticketNumber } from './DayTicket.tsx'
import { prepareGame } from './games/registry.ts'
import { precisionText } from './games/words.ts'
import { SceneBoundary } from './scene/SceneBoundary.tsx'
import styles from './TodayPage.module.css'
import { TodayStandings } from './TodayStandings.tsx'

// Il 3D pesa più del resto dell'app: si scarica solo qui, e intanto la pagina è già leggibile.
const GameScene = lazy(() => import('./GameScene.tsx'))

/** Sotto il biglietto: giocare, riprendere, ritentare o, finiti i tentativi, confrontarsi. */
function Actions({ today }: { today: TodayDto }) {
  const { mine, attempts, practice, date, game } = today
  const play = `sfide/${date}/gioca`
  if (attempts.open) {
    return (
      <>
        <p>La partita è ancora in corso: il tempo passa!</p>
        <ButtonLink to={play}>
          <Play size={22} strokeWidth={2.75} aria-hidden="true" />
          Riprendi la partita
        </ButtonLink>
      </>
    )
  }
  if (!mine) {
    return (
      <>
        <p>{game.tagline}</p>
        <ButtonLink to={play} shine>
          <Play size={22} strokeWidth={2.75} aria-hidden="true" />
          Gioca ora
        </ButtonLink>
        {practice ? (
          <ButtonLink to="prova" variant="quiet">
            <Gamepad2 size={22} strokeWidth={2.4} aria-hidden="true" />
            Prova senza gettoni
          </ButtonLink>
        ) : (
          <p className={styles.used}>
            <Gamepad2 size={20} strokeWidth={2.4} aria-hidden="true" />
            Prova di oggi già fatta
          </p>
        )}
      </>
    )
  }
  return (
    <>
      <p className={styles.mine}>
        <Coins value={mine.points} size={34} plus className={styles.won} />
        <span>{precisionText(mine.accuracy, mine.forfeit)}</span>
      </p>
      {attempts.left > 0 ? (
        <>
          <ButtonLink to={play}>
            <RotateCcw size={21} strokeWidth={2.75} aria-hidden="true" />
            Fai il secondo tentativo
          </ButtonLink>
          <ButtonLink to={`sfide/${date}`} variant="quiet">
            Vedi i risultati
          </ButtonLink>
        </>
      ) : (
        <div className={styles.only}>
          <ButtonLink to={`sfide/${date}`}>Vedi i risultati</ButtonLink>
        </div>
      )}
    </>
  )
}

export function TodayPage() {
  const group = useOpenGroup()
  const { data: today, error, refetch } = useToday(group.id)
  const client = useQueryClient()
  const gameId = today?.game.id
  useEffect(() => {
    if (gameId) prepareGame(client, gameId)
  }, [client, gameId])

  if (!today) return error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />

  const { game } = today
  return (
    <>
      <DayTicket
        eyebrow="Sfida di oggi"
        corner={ticketNumber(today.date)}
        title={game.name}
        note={!today.closed && <Countdown closesAt={today.closesAt} />}
        scene={
          <SceneBoundary>
            <Suspense>
              <GameScene game={game.id} />
            </Suspense>
          </SceneBoundary>
        }
      >
        <Actions today={today} />
      </DayTicket>
      <TodayStandings today={today} />
      <BonusCard today={today} />
      <BossCard />
    </>
  )
}
