import type { StandingDto } from '../../../shared/api.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { PlayerLink } from '../profile/PlayerLink.tsx'
import { AVATAR_FILL, edgeOf } from '../../styles/theme.ts'
import styles from './Pillars.module.css'

const MIN = 14
const MAX = 195

/** Tutto il gruppo in piedi sulla propria colonna, alta quanto i punti. Chi deve ancora giocare oggi è sbiadito. I numeri sono nell'elenco sotto. */
export function Pillars({ standings }: { standings: StandingDto[] }) {
  const top = Math.max(...standings.map((s) => s.points))
  return (
    <div className={top > 0 ? styles.pillars : `${styles.pillars} ${styles.level}`} aria-hidden="true">
      {standings.map(({ player, points, waitingToday }) => {
        const fill = AVATAR_FILL[player.avatar.color]
        return (
        <div key={player.id} className={waitingToday ? `${styles.pillar} ${styles.waiting}` : styles.pillar}>
          {/* Le colonne sono solo da guardare (i numeri sono nell'elenco), ma il personaggio si tocca. */}
          <PlayerLink player={player} className={styles.avatar} decorative>
            <Avatar avatar={player.avatar} size={60} />
          </PlayerLink>
          <div
            className={styles.bar}
            style={{ height: MIN + (MAX - MIN) * (points / (top || 1)), background: fill, borderColor: edgeOf(fill) }}
          />
        </div>
        )
      })}
    </div>
  )
}
