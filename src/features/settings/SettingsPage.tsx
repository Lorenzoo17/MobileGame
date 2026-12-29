import { CircleHelp, LogOut, Music, PersonStanding, Volume2 } from 'lucide-react'
import { useState } from 'react'
import { useLocation } from 'react-router'
import { chooseAudio, useAudioSettings } from '../../audio/settings.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { BackBar, CornerLink, Page } from '../../components/Page.tsx'
import { LinkRow, Rows, SwitchRow } from '../../components/Rows.tsx'
import { chooseCalm, useCalm } from '../../lib/calm.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useMaybeOpenGroup } from '../groups/GroupLayout.tsx'
import { backFrom } from '../profile/PlayerLink.tsx'
import { Account } from './Account.tsx'
import { Help } from './Help.tsx'
import { Notifications } from './Notifications.tsx'
import styles from './SettingsPage.module.css'

/** Musica, suoni e movimento: valgono solo per questo telefono. */
function Game() {
  const { music, effects, muted } = useAudioSettings()
  const calm = useCalm()
  return (
    <Rows>
      <SwitchRow icon={Music} label="Musica" checked={music && !muted} onChange={(on) => chooseAudio('music', on)} />
      <SwitchRow icon={Volume2} label="Effetti sonori" checked={effects && !muted} onChange={(on) => chooseAudio('effects', on)} />
      <SwitchRow icon={PersonStanding} label="Riduci movimento" checked={calm} onChange={chooseCalm} />
    </Rows>
  )
}

/** Le impostazioni; aperte dal profilo di un gruppo ne prendono il colore e il nome che si ha lì. */
export function SettingsPage() {
  const me = useCurrentUser()
  const group = useMaybeOpenGroup()
  const { pathname, state } = useLocation()
  const [open, setOpen] = useState<'help' | 'account' | null>(null)
  const base = group ? `/gruppi/${group.id}` : ''
  const name = (group ? group.members.find((m) => m.id === me.id)?.name : me.lastName) ?? 'Il tuo profilo'
  const profile = { to: `${base}/profilo`, state: { back: pathname } }

  return (
    <Page>
      <BackBar
        to={backFrom(state, base || '/') ?? (group ? profile.to : '/')}
        label="Torna indietro"
        title="Impostazioni"
        corner={
          <CornerLink {...profile} aria-label="Il tuo profilo">
            <Avatar avatar={me.avatar} size={36} />
          </CornerLink>
        }
      />
      <header>
        <h1>Preferenze</h1>
        <p className={styles.sub}>Personalizza la tua esperienza.</p>
      </header>
      <Rows>
        <LinkRow {...profile} icon={<Avatar avatar={me.avatar} size={42} />} label={name} detail="Profilo e aspetto" />
      </Rows>

      <section className={styles.section} aria-labelledby="gioco">
        <h2 id="gioco">Gioco</h2>
        <Game />
      </section>
      <section className={styles.section} aria-labelledby="notifiche">
        <h2 id="notifiche">Notifiche</h2>
        <Notifications />
      </section>
      <Rows>
        <LinkRow icon={CircleHelp} label="Come si gioca" onClick={() => setOpen('help')} />
        <LinkRow icon={LogOut} label="Account e uscita" onClick={() => setOpen('account')} />
      </Rows>

      {open === 'help' && <Help onClose={() => setOpen(null)} />}
      {open === 'account' && <Account onClose={() => setOpen(null)} />}
    </Page>
  )
}
