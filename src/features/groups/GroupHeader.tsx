import { Store } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { GroupDto } from '../../../shared/api.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Decoration } from '../../components/Decoration.tsx'
import { useCurrentUser } from '../auth/currentUser.ts'
import styles from './GroupHeader.module.css'

type Props = {
  group: Pick<GroupDto, 'id' | 'name' | 'decoration'>
  /** Accanto al proprio profilo: i gettoni. */
  children?: ReactNode
}

/** La testata del gruppo: i banconi, il nome e, a destra, i propri gettoni e il proprio profilo. */
export function GroupHeader({ group, children }: Props) {
  const me = useCurrentUser()
  return (
    <header className={styles.header} data-decoration={group.decoration ?? undefined} data-light>
      <Decoration id={group.decoration} />
      <div className={styles.bar}>
        <Link to="/" className={styles.corner} aria-label="I tuoi gruppi" viewTransition>
          <Store size={24} strokeWidth={2.4} />
        </Link>
        <h1 className={styles.name}>{group.name}</h1>
        {children}
        <Link to={`/gruppi/${group.id}/profilo`} className={styles.corner} aria-label="Il tuo profilo" viewTransition>
          <Avatar avatar={me.avatar} size={40} />
        </Link>
      </div>
    </header>
  )
}
