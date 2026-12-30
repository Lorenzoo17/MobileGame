import { Gamepad2, Trophy, Users } from 'lucide-react'
import type { CSSProperties } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router'
import { MyCoins } from '../play/MyCoins.tsx'
import { GroupHeader } from './GroupHeader.tsx'
import { useOpenGroup } from './GroupLayout.tsx'
import styles from './GroupTabs.module.css'

/** Cornice delle tre sezioni principali. Partita e confronto stanno fuori, a schermo intero. */
export function GroupTabs() {
  const group = useOpenGroup()
  const base = `/gruppi/${group.id}`
  const { pathname } = useLocation()
  const tabs = [
    { to: base, label: 'Oggi', Icon: Gamepad2 },
    { to: `${base}/classifica`, label: 'Stagione', Icon: Trophy },
    { to: `${base}/amici`, label: 'Amici', Icon: Users },
  ]
  const at = tabs.findIndex((tab) => tab.to === pathname)

  return (
    <div className={styles.shell}>
      <GroupHeader group={group}>
        <MyCoins />
      </GroupHeader>
      <main className={styles.content}>
        <Outlet context={group} />
      </main>
      <nav className={styles.tabs} aria-label="Sezioni del gruppo">
        {/* La pillola gialla è una sola, e scivola sotto la sezione aperta. */}
        <span className={styles.marker} style={{ '--at': at } as CSSProperties} aria-hidden="true">
          <span className={styles.icon} />
          &nbsp;
        </span>
        {tabs.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end replace viewTransition className={styles.tab} data-sound="tab">
            <span className={styles.icon}>
              <Icon size={24} strokeWidth={2.3} aria-hidden="true" />
            </span>
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
