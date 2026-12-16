import { Check } from 'lucide-react'
import { lazy, Suspense } from 'react'
import type { PlayerDto, TodayDto } from '../../../shared/api.ts'
import { useToday } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { ButtonLink } from '../../components/Button.tsx'
import { LoadError, Loading } from '../../components/Page.tsx'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { PlayerLink } from '../profile/PlayerLink.tsx'
import { Countdown } from './Countdown.tsx'
import { clientGame, scoreText } from './games/registry.ts'
import { SceneBoundary } from './scene/SceneBoundary.tsx'
import styles from './TodayPage.module.css'
import { TodayStandings } from './TodayStandings.tsx'
import { Waiting } from './Waiting.tsx'
import { WeekBonus } from './WeekBonus.tsx'

// Il 3D pesa più del resto dell'app: si scarica solo qui, e intanto la pagina è già leggibile.
const GameScene = lazy(() => import('./GameScene.tsx'))

function Players({ members, today }: { members: PlayerDto[]; today: TodayDto }) {
  const { playedIds } = today
  const count = members.filter((m) => playedIds.includes(m.id)).length
  return (
    <div className={styles.players}>
      <div className={styles.status}>
        <p>{count === 0 ? 'Non ha ancora giocato nessuno' : `Partite di oggi: ${count} su ${members.length}`}</p>
        {!today.closed && <Countdown closesAt={today.closesAt} className={styles.time} />}
      </div>
      <ul>
        {members.map((member) => {
          const played = playedIds.includes(member.id)
          return (
            <li key={member.id} className={styles.player}>
              <PlayerLink
                player={member}
                label={`${member.name}: ${played ? 'ha giocato' : 'deve ancora giocare'}. Apri il profilo`}
                className={played ? styles.link : `${styles.link} ${styles.waiting}`}
              >
                <Avatar avatar={member.avatar} size={32} />
              </PlayerLink>
              {played && (
                <span className={styles.check}>
                  <Check size={11} strokeWidth={4} aria-hidden="true" />
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function Actions({ today }: { today: TodayDto }) {
  const game = clientGame(today.game.id)
  if (today.mine) {
    const { score, points, forfeit } = today.mine
    return (
      <div className={styles.actions}>
        <p className={styles.mine}>
          {scoreText(today.game.id, score, forfeit)}, <strong>{points}</strong> punti
        </p>
        <ButtonLink to={`sfide/${today.date}`}>Confronta {game ? `le ${game.moveName.many}` : 'i risultati'}</ButtonLink>
      </div>
    )
  }
  // Chi entra quando hanno già giocato tutti non può riaprire la sfida: gioca da domani.
  if (today.closed) {
    return (
      <div className={styles.actions}>
        <p className={styles.mine}>Oggi hanno già giocato tutti prima del tuo arrivo: tu giochi da domani.</p>
        <ButtonLink to={`sfide/${today.date}`} variant="secondary">Guarda com’è andata</ButtonLink>
      </div>
    )
  }
  return (
    <div className={styles.actions}>
      <ButtonLink to={`sfide/${today.date}/gioca`}>Gioca</ButtonLink>
      <ButtonLink to="prova" variant="quiet">
        Prova prima, senza punti
      </ButtonLink>
    </div>
  )
}

export function TodayPage() {
  const group = useOpenGroup()
  const { data: today, error, refetch } = useToday(group.id)

  if (!today) return error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />

  const { game, previousDate } = today
  return (
    <>
      <article className={styles.card}>
        <div className={styles.game}>
          <div>
            <h2 className={styles.title}>{game.name}</h2>
            <p className={styles.tagline}>{game.tagline}</p>
          </div>
          <div className={styles.icon} aria-hidden="true">
            <SceneBoundary>
              <Suspense>
                <GameScene game={game.id} />
              </Suspense>
            </SceneBoundary>
          </div>
        </div>
        <Actions today={today} />
        <Players members={group.members} today={today} />
      </article>

      <TodayStandings today={today} />
      <Waiting today={today} />

      <WeekBonus season={today.season} />

      {previousDate && (
        <div className={styles.previous}>
          <ButtonLink to={`sfide/${previousDate}`} variant="quiet">
            Rivedi la sfida precedente
          </ButtonLink>
        </div>
      )}
    </>
  )
}
