import { useSearchParams } from 'react-router'
import type { LeaderboardDto, SeasonChoice, StandingDto } from '../../../shared/api.ts'
import { useLeaderboard } from '../../api/hooks.ts'
import { LoadError, Loading } from '../../components/Page.tsx'
import { formatMissing, formatRange } from '../../lib/format.ts'
import { useCurrentUser } from '../auth/RequireUser.tsx'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import styles from './LeaderboardPage.module.css'
import { Pillars } from './Pillars.tsx'

const SEASONS: { value: SeasonChoice; label: string }[] = [
  { value: 'current', label: 'In corso' },
  { value: 'previous', label: 'Precedente' },
]

function detailFor({ daysPlayed, waitingToday }: StandingDto, isMe: boolean): string {
  const days = daysPlayed === 1 ? '1 sfida' : `${daysPlayed} sfide`
  if (!waitingToday) return days
  const waiting = isMe ? 'oggi tocca a te' : 'oggi deve ancora giocare'
  return daysPlayed === 0 ? waiting : `${days}, ${waiting}`
}

function Provisional({ board }: { board: LeaderboardDto }) {
  const me = useCurrentUser()
  const missing = board.standings.filter((s) => s.waitingToday).map((s) => s.player)
  const onlyOnePlayed = board.standings.length - missing.length === 1
  return (
    <p>
      Classifica provvisoria: {formatMissing(missing, me.id)}.{' '}
      {onlyOnePlayed
        ? 'La sfida di oggi comincia a dare punti quando gioca una seconda persona.'
        : 'I punti di oggi possono cambiare finché non avete giocato tutti, o fino a mezzanotte.'}
    </p>
  )
}

function Standings({ board }: { board: LeaderboardDto }) {
  const me = useCurrentUser()
  return (
    <ol>
      {board.standings.map((standing) => {
        const { player, position, points, daysPlayed } = standing
        const isMe = player.id === me.id
        return (
          <li key={player.id} className={styles.row}>
            {/* Senza nemmeno una sfida non c'è un piazzamento da mostrare. */}
            <span className={styles.position}>{daysPlayed > 0 ? position : '–'}</span>
            <div>
              <p className={isMe ? `${styles.name} ${styles.mine}` : styles.name}>{player.name}</p>
              <p className={styles.detail}>{detailFor(standing, isMe)}</p>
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
          {board && <p className={styles.dates}>Stagione {formatRange(board.startDate, board.endDate)}</p>}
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
      {board?.provisional && <Provisional board={board} />}
      {board && board.challengesPlayed > 0 && <Standings board={board} />}
      {board &&
        (board.challengesPlayed > 0 ? (
          <p>Chi vince la sfida prende 100 punti, gli altri un po’ meno a ogni posizione. Contano le 4 sfide migliori della settimana.</p>
        ) : (
          <p>
            {season === 'current'
              ? 'Per ora siete tutti alla pari.'
              : 'In questa stagione non avete giocato.'}
          </p>
        ))}
      {!board && (error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />)}
    </>
  )
}
