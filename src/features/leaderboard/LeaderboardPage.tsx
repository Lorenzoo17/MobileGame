import { useSearchParams } from 'react-router'
import type { LeaderboardDto, SeasonChoice } from '../../../shared/api.ts'
import { useLeaderboard } from '../../api/hooks.ts'
import { LoadError, Loading } from '../../components/Page.tsx'
import { formatMonth } from '../../lib/format.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import styles from './LeaderboardPage.module.css'
import { Pillars } from './Pillars.tsx'
import { SeasonCalendar } from './SeasonCalendar.tsx'
import { SeasonSummary } from './SeasonSummary.tsx'

const SEASONS: { value: SeasonChoice; label: string }[] = [
  { value: 'current', label: 'Questo mese' },
  { value: 'previous', label: 'Mese scorso' },
]

function Standings({ board }: { board: LeaderboardDto }) {
  const me = useCurrentUser()
  return (
    <ol>
      {board.standings.map((standing) => {
        const { player, position, points, daysPlayed } = standing
        const isMe = player.id === me.id
        const days = daysPlayed === 1 ? '1 sfida' : `${daysPlayed} sfide`
        return (
          <li key={player.id} className={styles.row}>
            {/* Senza nemmeno una sfida non c'è un piazzamento da mostrare. */}
            <span className={styles.position}>{daysPlayed > 0 ? position : '–'}</span>
            <div>
              <p className={isMe ? `${styles.name} ${styles.mine}` : styles.name}>{player.name}</p>
              <p className={styles.detail}>{days}</p>
            </div>
            <span className={styles.points}>{points}</span>
          </li>
        )
      })}
    </ol>
  )
}

export function LeaderboardPage() {
  const group = useOpenGroup()
  // Nell'indirizzo, così il confronto di una vecchia sfida può aprire la stagione giusta.
  const [params, setParams] = useSearchParams()
  const season: SeasonChoice = params.get('stagione') === 'precedente' ? 'previous' : 'current'
  const setSeason = (choice: SeasonChoice) =>
    setParams(choice === 'previous' ? { stagione: 'precedente' } : {}, { replace: true })
  const { data: board, error, refetch } = useLeaderboard(group.id, season)

  return (
    <>
      <header className={styles.header}>
        <div>
          <h2 className={styles.title}>Classifica</h2>
          {board && <p className={styles.dates}>Stagione di {formatMonth(board.id)}</p>}
        </div>
        <div className={styles.switch} role="group" aria-label="Stagione">
          {SEASONS.map(({ value, label }) => (
            <button key={value} type="button" aria-pressed={season === value} onClick={() => setSeason(value)}>
              {label}
            </button>
          ))}
        </div>
      </header>

      {board && <Pillars standings={board.standings} />}
      {board?.final && <p>Classifica finale.</p>}
      {board && <SeasonSummary board={board} />}
      {board && board.challengesPlayed > 0 && <Standings board={board} />}
      {board?.challengesPlayed === 0 && (
        <p>{season === 'current' ? 'Per ora siete tutti alla pari.' : 'Il mese scorso non avete giocato.'}</p>
      )}
      {board && <SeasonCalendar board={board} groupId={group.id} />}
      {!board && (error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />)}
    </>
  )
}
