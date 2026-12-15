import { Link } from 'react-router'
import type { TodayDto } from '../../../shared/api.ts'
import { useChallengeResults } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { useCurrentUser } from '../auth/RequireUser.tsx'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { clientGame } from './games/registry.ts'
import styles from './TodayStandings.module.css'

/**
 * La classifica della sfida di oggi. Finché non giochi vedi chi ha già giocato, ma non come:
 * i punteggi degli altri restano coperti, come nel server.
 */
export function TodayStandings({ today }: { today: TodayDto }) {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const canSee = today.mine !== null || today.closed
  const { data: results } = useChallengeResults(group.id, today.date, canSee)
  const game = clientGame(today.game.id)
  if (today.playedIds.length === 0) return null

  return (
    <section className={styles.section} aria-labelledby="classifica-oggi">
      <header className={styles.header}>
        <h2 id="classifica-oggi">Classifica di oggi</h2>
        <Link to="classifica" className={styles.all}>
          Del mese
        </Link>
      </header>
      <ol>
        {canSee
          ? results?.entries.map(({ player, position, score, points }) => (
              <li key={player.id} className={player.id === me.id ? `${styles.row} ${styles.mine}` : styles.row}>
                <span className={styles.position}>{position}</span>
                <Avatar avatar={player.avatar} size={36} />
                <span>
                  <span className={styles.name}>{player.name}</span>
                  <span className={styles.detail}>{game?.describeScore(score) ?? score}</span>
                </span>
                <span className={styles.points}>+{points}</span>
              </li>
            ))
          : group.members
              .filter((m) => today.playedIds.includes(m.id))
              .map((player) => (
                <li key={player.id} className={styles.row}>
                  <span className={styles.position}>–</span>
                  <Avatar avatar={player.avatar} size={36} />
                  <span className={styles.name}>{player.name}</span>
                  <span className={styles.hidden} aria-label="punteggio coperto">?</span>
                </li>
              ))}
      </ol>
      {!canSee && <p className={styles.note}>Gioca per scoprire i punteggi.</p>}
    </section>
  )
}
