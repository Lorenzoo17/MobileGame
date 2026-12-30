import type { ChallengeEntryDto, ChallengeResultsDto } from '../../../shared/api.ts'
import { BEAT_COINS, PLAY_COINS, pointsOf, weekOf } from '../../../shared/season.ts'
import { formatNames, formatNumber } from '../../lib/format.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { scoreText } from './games/words.ts'
import styles from './PointsSheet.module.css'

const WEEK_NAMES = ['Prima settimana', 'Seconda settimana', 'Terza settimana', 'Ultima settimana']

/** Come una partita è diventata gettoni, riga per riga: aver giocato, amici battuti, settimana. */
export function PointsLines({ entry, results }: { entry: ChallengeEntryDto; results: ChallengeResultsDto }) {
  const me = useCurrentUser()
  // Battuti: chi ha fatto peggio (a pari punteggio e spareggio si resta pari, nessuno batte nessuno).
  const beaten = results.entries.filter((e) => e.position > entry.position).map((e) => (e.player.id === me.id ? 'te' : e.player.name))
  const parts = pointsOf(entry.beaten, results.date)

  const lines = entry.forfeit
    ? [{ label: 'Partita abbandonata', detail: 'Un tentativo perso vale zero.', value: '0' }]
    : [
        {
          label: 'Partita giocata',
          detail: `Nel gioco: ${scoreText(results.game.id, entry.score)}`,
          value: `+${parts.play}`,
        },
        {
          label: 'Amici battuti',
          detail: beaten.length > 0 ? `${formatNames(beaten)}: +${BEAT_COINS} a testa` : results.closed ? 'Nessuno' : 'Per ora nessuno',
          value: `+${parts.friends}`,
        },
        ...(results.multiplier > 1
          ? [
              {
                label: WEEK_NAMES[weekOf(results.date) - 1]!,
                detail: `(${parts.play} + ${parts.friends}) × ${formatNumber(results.multiplier)} = ${formatNumber((parts.play + parts.friends) * results.multiplier)}`,
                value: `×${formatNumber(results.multiplier)}`,
              },
            ]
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
    Finire una partita vale {PLAY_COINS} gettoni, ogni amico battuto altri {BEAT_COINS}. Il totale si moltiplica per la settimana e si
    arrotonda.
    {open && ' La giornata è ancora aperta: il conto può cambiare con le partite degli altri.'}
  </p>
)
