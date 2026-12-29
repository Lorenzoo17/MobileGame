import type { ChallengeEntryDto, ChallengeResultsDto } from '../../../shared/api.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Coins } from '../../components/Coin.tsx'
import { Sheet } from '../../components/Sheet.tsx'
import { formatLongDay } from '../../lib/format.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { PlayerLink } from '../profile/PlayerLink.tsx'
import { PointsLines, PointsNote } from './PointsLines.tsx'
import styles from './PointsSheet.module.css'

type Props = { entry: ChallengeEntryDto; results: ChallengeResultsDto; onClose: () => void }

/** Il risultato di una persona in una giornata e come è diventato gettoni. Dal personaggio si va al profilo. */
export function PointsSheet({ entry, results, onClose }: Props) {
  const me = useCurrentUser()
  const isMe = entry.player.id === me.id

  return (
    <Sheet title={formatLongDay(results.date)} onClose={onClose}>
      <PlayerLink
        player={entry.player}
        className={styles.who}
        label={isMe ? 'Vedi il tuo profilo' : `Vedi il profilo di ${entry.player.name}`}
      >
        <Avatar avatar={entry.player.avatar} size={64} />
        <span>
          <span className={styles.name}>{isMe ? `${entry.player.name} · Tu` : entry.player.name}</span>
          <span className={styles.detail}>
            {results.game.name} · {entry.position}° su {results.entries.length}
          </span>
          <span className={styles.profile}>{isMe ? 'Il tuo profilo' : 'Vedi il profilo'}</span>
        </span>
      </PlayerLink>

      <ul className={styles.lines}>
        <PointsLines entry={entry} results={results} />
        <li className={`${styles.line} ${styles.total}`}>
          <span className={styles.label}>Totale</span>
          <Coins value={entry.points} size={28} plus className={styles.sum} />
        </li>
      </ul>

      <PointsNote open={!results.closed} />
    </Sheet>
  )
}
