import { Gamepad2, Trophy, Users } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'
import { GroupHeader } from './GroupHeader.tsx'
import { useOpenGroup } from './GroupLayout.tsx'
import styles from './GroupTabs.module.css'

/** Cornice delle tre sezioni principali. Partita e confronto stanno fuori, a schermo intero. */
export function GroupTabs() {
  const group = useOpenGroup()
  const base = `/gruppi/${group.id}`
  const tabs = [
    { to: base, label: 'Oggi', Icon: Gamepad2 },
    { to: `${base}/classifica`, label: 'Classifica', Icon: Trophy },
    { to: `${base}/amici`, label: 'Amici', Icon: Users },
  ]

  return (
    <div className={styles.shell}>
      <GroupHeader group={group} />
      <main className={styles.content}>
        <Outlet context={group} />
      </main>
      <nav className={styles.tabs} aria-label="Sezioni del gruppo">
        {tabs.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end replace className={styles.tab} data-sound="tab">
            <Icon size={26} strokeWidth={2.4} aria-hidden="true" />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
