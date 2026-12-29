import type { ChallengeEntryDto, ChallengeResultsDto } from '../../../shared/api.ts'
import { BEAT_BONUS, pointsOf, weekOf } from '../../../shared/season.ts'
import { formatNames, formatNumber } from '../../lib/format.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { scoreText } from './games/words.ts'
import styles from './PointsSheet.module.css'

const WEEK_NAMES = ['Prima settimana', 'Seconda settimana', 'Terza settimana', 'Ultima settimana']

/** Come una partita è diventata gettoni, riga per riga: precisione, amici battuti, settimana. */
export function PointsLines({ entry, results }: { entry: ChallengeEntryDto; results: ChallengeResultsDto }) {
  const me = useCurrentUser()
  const isMe = entry.player.id === me.id
  // Battuti: chi ha fatto peggio (a pari punteggio e spareggio si resta pari, nessuno batte nessuno).
  const beaten = results.entries.filter((e) => e.position > entry.position).map((e) => (e.player.id === me.id ? 'te' : e.player.name))
  const parts = pointsOf(entry.accuracy, entry.beaten, results.date)

  const lines = entry.forfeit
    ? [{ label: 'Partita abbandonata', detail: 'Un tentativo perso vale zero.', value: '0' }]
    : [
        {
          label: isMe ? 'La tua precisione' : 'Precisione',
          detail: `Nel gioco: ${scoreText(results.game.id, entry.score)}`,
          value: `${entry.accuracy}%`,
        },
        {
          label: 'Amici battuti',
          detail:
            beaten.length > 0 ? `${formatNames(beaten)}: +${BEAT_BONUS * 100}% a testa` : results.closed ? 'Nessuno' : 'Per ora nessuno',
          value: `+${parts.friends}`,
        },
        ...(results.multiplier > 1
          ? [{ label: WEEK_NAMES[weekOf(results.date) - 1]!, detail: null, value: `×${formatNumber(results.multiplier)}` }]
          : []),
      ]

  return (
    <>
      {lines.map(({ label, detail, value }) => (
        <li key={label} className={styles.line}>
          <span>
            <span className={styles.label}>{label}</span>
            {detail && <span className={styles.detail}>{detail}</span>}
          </span>
          <span className={styles.value}>{value}</span>
        </li>
      ))}
    </>
  )
}

export const PointsNote = ({ open }: { open: boolean }) => (
  <p className={styles.note}>
    Ogni punto di precisione è un gettone, e ogni amico battuto aggiunge il {BEAT_BONUS * 100}%.
    {open && ' La giornata è ancora aperta: se chi manca fa peggio, i gettoni salgono.'}
  </p>
)
