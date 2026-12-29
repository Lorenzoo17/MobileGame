import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'
import type { PlayerDto } from '../../../shared/api.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import styles from './PlayerLink.module.css'

type Props = {
  player: Pick<PlayerDto, 'id' | 'name'>
  children: ReactNode
  /** Cosa legge lo screen reader; di base "Profilo di …". */
  label?: string
  className?: string
  /** Fuori dall'ordine del tab, quando la stessa persona è già raggiungibile altrove nella pagina. */
  decorative?: boolean
}

/** Il personaggio di qualcuno del gruppo: toccandolo si apre il suo profilo (il proprio, se sei tu). */
export function PlayerLink({ player, children, label, className, decorative }: Props) {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const { pathname, search } = useLocation()
  const isMe = player.id === me.id
  return (
    <Link
      to={isMe ? `/gruppi/${group.id}/profilo` : `/gruppi/${group.id}/amici/${player.id}`}
      // Per tornare qui con la freccia, invece che alla lista degli amici.
      state={{ back: pathname + search }}
      className={className ?? styles.link}
      aria-label={label ?? (isMe ? 'Il tuo profilo' : `Profilo di ${player.name}`)}
      tabIndex={decorative ? -1 : undefined}
      viewTransition
    >
      {children}
    </Link>
  )
}

/**
 * Da dove si era arrivati, se è una pagina dell'app che inizia con prefix.
 * Solo percorsi interni: un indirizzo esterno non può finire nella freccia indietro.
 */
export function backFrom(state: unknown, prefix: string): string | null {
  const back = (state as { back?: unknown } | null)?.back
  return typeof back === 'string' && back.startsWith(prefix) && !back.startsWith('//') ? back : null
}
