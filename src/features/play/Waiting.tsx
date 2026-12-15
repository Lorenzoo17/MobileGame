import type { TodayDto } from '../../../shared/api.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { PlayerLink } from '../profile/PlayerLink.tsx'
import styles from './Waiting.module.css'

/** Chi deve ancora giocare oggi. */
export function Waiting({ today }: { today: TodayDto }) {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const waiting = group.members.filter((m) => m.id !== me.id && !today.playedIds.includes(m.id))
  if (today.closed || waiting.length === 0) return null

  return (
    <section className={styles.section} aria-labelledby="da-giocare">
      <h2 id="da-giocare">Devono ancora giocare</h2>
      <ul>
        {waiting.map((member) => (
          <li key={member.id} className={styles.row}>
            <PlayerLink player={member}>
              <Avatar avatar={member.avatar} size={36} />
            </PlayerLink>
            <span className={styles.name}>{member.name}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
