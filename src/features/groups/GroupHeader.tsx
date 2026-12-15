import { House } from 'lucide-react'
import { Link } from 'react-router'
import type { GroupDto } from '../../../shared/api.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Decoration } from '../../components/Decoration.tsx'
import { Motif } from '../../components/Motif.tsx'
import { useCurrentUser } from '../auth/currentUser.ts'
import styles from './GroupHeader.module.css'

/** Il tendone del gruppo: casa a sinistra, nome al centro, il proprio profilo a destra. */
export function GroupHeader({ group }: { group: Pick<GroupDto, 'id' | 'name' | 'color' | 'decoration'> }) {
  const me = useCurrentUser()
  return (
    <header className={styles.header} data-decoration={group.decoration ?? undefined}>
      <Motif color={group.color} />
      <Decoration id={group.decoration} />
      <div className={styles.bar}>
        <Link to="/" className={styles.corner} aria-label="I tuoi gruppi" viewTransition>
          <House size={26} strokeWidth={2.75} />
        </Link>
        <h1 className={styles.name}>{group.name}</h1>
        <Link
          to={`/gruppi/${group.id}/profilo`}
          className={styles.corner}
          aria-label="Il tuo profilo in questo gruppo"
          viewTransition
        >
          <Avatar avatar={me.avatar} size={44} />
        </Link>
      </div>
    </header>
  )
}
