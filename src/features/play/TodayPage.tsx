import { Check } from 'lucide-react'
import { lazy, Suspense } from 'react'
import type { PlayerDto, TodayDto } from '../../../shared/api.ts'
import { useToday } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { ButtonLink } from '../../components/Button.tsx'
import { LoadError, Loading } from '../../components/Page.tsx'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { MiniStandings } from '../leaderboard/MiniStandings.tsx'
import { SceneBoundary } from './scene/SceneBoundary.tsx'
import styles from './TodayPage.module.css'

// Il 3D pesa più del resto dell'app: si scarica solo qui, e intanto la pagina è già leggibile.
const GameScene = lazy(() => import('./GameScene.tsx'))

function Players({ members, playedIds }: { members: PlayerDto[]; playedIds: string[] }) {
  const count = members.filter((m) => playedIds.includes(m.id)).length
  return (
    <div className={styles.players}>
      <p>{count === 0 ? 'Non ha ancora giocato nessuno' : `Partite di oggi: ${count} su ${members.length}`}</p>
      <ul>
        {members.map((member) => {
          const played = playedIds.includes(member.id)
          return (
            <li key={member.id} className={styles.player}>
              <span className={played ? undefined : styles.waiting}>
                <Avatar
                  avatar={member.avatar}
                  size={32}
                  label={`${member.name}: ${played ? 'ha giocato' : 'deve ancora giocare'}`}
                />
              </span>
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
  if (today.myScore !== null) {
    return (
      <div className={styles.actions}>
        <p className={styles.mine}>
          Hai portato <strong>{today.myScore}</strong> passeggeri
        </p>
        <ButtonLink to={`sfide/${today.date}`}>Confronta le rotte</ButtonLink>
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

  const { game, playedIds, previousDate } = today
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
        <Players members={group.members} playedIds={playedIds} />
      </article>

      <MiniStandings />

      <section className={styles.how} aria-labelledby="regole">
        <h2 id="regole">Come si gioca</h2>
        <ol className={styles.rules}>
          {game.rules.map((rule) => (
            <li key={rule}>{rule}</li>
          ))}
        </ol>
      </section>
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
