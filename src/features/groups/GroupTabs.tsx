import { Gamepad2, House, Trophy, Users } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router'
import { Avatar } from '../../components/Avatar.tsx'
import { Motif } from '../../components/Motif.tsx'
import { useCurrentUser } from '../auth/RequireUser.tsx'
import { useOpenGroup } from './GroupLayout.tsx'
import styles from './GroupTabs.module.css'

/** Cornice delle tre sezioni principali. Partita e confronto stanno fuori, a schermo intero. */
export function GroupTabs() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const base = `/gruppi/${group.id}`
  const tabs = [
    { to: base, label: 'Oggi', Icon: Gamepad2 },
    { to: `${base}/classifica`, label: 'Classifica', Icon: Trophy },
    { to: `${base}/amici`, label: 'Amici', Icon: Users },
  ]

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <Motif color={group.color} />
        <div className={styles.bar}>
          <Link to="/" className={styles.corner} aria-label="I tuoi gruppi">
            <House size={26} strokeWidth={2.75} />
          </Link>
          <h1 className={styles.name}>{group.name}</h1>
          <Link to={`${base}/profilo`} className={styles.corner} aria-label="Il tuo profilo in questo gruppo">
            <Avatar avatar={me.avatar} size={44} />
          </Link>
        </div>
      </header>
      <main className={styles.content}>
        <Outlet context={group} />
      </main>
      <nav className={styles.tabs} aria-label="Sezioni del gruppo">
        {tabs.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end replace className={styles.tab}>
            <Icon size={26} strokeWidth={2.4} aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
