import { useState } from 'react'
import { useLogout } from '../../api/hooks.ts'
import { Button } from '../../components/Button.tsx'
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx'
import { BackBar, Page } from '../../components/Page.tsx'
import { useCurrentUser } from '../auth/currentUser.ts'
import { DeleteAccount } from './DeleteAccount.tsx'
import { Help } from './Help.tsx'
import { Notifications } from './Notifications.tsx'
import { Sounds } from './Sounds.tsx'
import styles from './SettingsPage.module.css'

export function SettingsPage() {
  const me = useCurrentUser()
  const logout = useLogout()
  const [leaving, setLeaving] = useState(false)

  return (
    <Page>
      <BackBar to="/" label="Torna ai gruppi" />
      <h1>Impostazioni</h1>

      <section className={styles.section} aria-labelledby="account">
        <h2 id="account">Account</h2>
        <p className={styles.email}>{me.email}</p>
        <Button variant="secondary" onClick={() => setLeaving(true)}>
          Esci dall’account
        </Button>
      </section>

      <Sounds />
      <Notifications />
      <Help />
      <DeleteAccount />

      {leaving && (
        <ConfirmDialog
          title="Uscire dall’account?"
          text={`Non perdi nulla. Per rientrare ti manderemo un codice nuovo a ${me.email}.`}
          confirmLabel="Esci"
          pending={logout.isPending}
          error={logout.error?.message}
          onConfirm={() => logout.mutate()}
          onClose={() => {
            logout.reset()
            setLeaving(false)
          }}
        />
      )}
    </Page>
  )
}
