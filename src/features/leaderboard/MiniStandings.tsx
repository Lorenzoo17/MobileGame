import { Link } from 'react-router'
import type { StandingDto } from '../../../shared/api.ts'
import { useLeaderboard } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { useCurrentUser } from '../auth/RequireUser.tsx'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import styles from './MiniStandings.module.css'

const TOP = 3

/** I primi tre, più la propria riga se si è più in basso. */
const shortList = (standings: StandingDto[], myId: string) =>
  standings.filter(({ player }, i) => i < TOP || player.id === myId)

/** Anteprima nella schermata Oggi. Se non si carica non si mostra: il gioco viene prima. */
export function MiniStandings() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const { data: board } = useLeaderboard(group.id, 'current')
  if (!board) return null

  return (
    <section className={styles.section} aria-labelledby="mini-classifica">
      <header className={styles.header}>
        <h2 id="mini-classifica">Classifica</h2>
        <Link to="classifica" className={styles.all}>
          Vedi tutta
        </Link>
      </header>
      {board.challengesPlayed === 0 ? (
        <p>Per ora siete tutti alla pari.</p>
      ) : (
        <>
          <ol>
            {shortList(board.standings, me.id).map(({ player, position, points, daysPlayed }) => (
              <li key={player.id} className={player.id === me.id ? `${styles.row} ${styles.mine}` : styles.row}>
                <span className={styles.position}>{daysPlayed > 0 ? position : '–'}</span>
                <Avatar avatar={player.avatar} size={36} />
                <span className={styles.name}>{player.name}</span>
                <span className={styles.points}>{points}</span>
              </li>
            ))}
          </ol>
          {board.provisional && <p className={styles.note}>Provvisoria: oggi non avete ancora giocato tutti.</p>}
        </>
      )}
    </section>
  )
}
