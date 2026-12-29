import { LogOut, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useLogout } from '../../api/hooks.ts'
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx'
import { LinkRow, Rows } from '../../components/Rows.tsx'
import { Sheet } from '../../components/Sheet.tsx'
import { useCurrentUser } from '../auth/currentUser.ts'
import { DeleteAccount } from './DeleteAccount.tsx'
import styles from './SettingsPage.module.css'

/** Con quale email si è entrati, l'uscita e l'eliminazione dell'account. */
export function Account({ onClose }: { onClose: () => void }) {
  const me = useCurrentUser()
  const logout = useLogout()
  const [asking, setAsking] = useState<'leave' | 'delete' | null>(null)

  return (
    <>
      <Sheet title="Account" onClose={onClose}>
        <p className={styles.email}>Sei dentro come {me.email}</p>
        <Rows plain>
          <LinkRow icon={LogOut} label="Esci dall’account" detail="Non perdi nulla" onClick={() => setAsking('leave')} />
          <LinkRow icon={Trash2} label="Elimina l’account" detail="Non si torna indietro" danger onClick={() => setAsking('delete')} />
        </Rows>
      </Sheet>
      {asking === 'leave' && (
        <ConfirmDialog
          title="Uscire dall’account?"
          text={`Non perdi nulla. Per rientrare ti manderemo un codice nuovo a ${me.email}.`}
          confirmLabel="Esci"
          pending={logout.isPending}
          error={logout.error?.message}
          onConfirm={() => logout.mutate()}
          onClose={() => {
            logout.reset()
            setAsking(null)
          }}
        />
      )}
      {asking === 'delete' && <DeleteAccount onClose={() => setAsking(null)} />}
    </>
  )
}
