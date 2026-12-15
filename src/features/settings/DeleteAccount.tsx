import { useState } from 'react'
import { useDeleteAccount } from '../../api/hooks.ts'
import { Button } from '../../components/Button.tsx'
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx'
import { TextField } from '../../components/TextField.tsx'
import { useCurrentUser } from '../auth/RequireUser.tsx'

/** Eliminazione dell'account, con l'email da riscrivere per conferma. */
export function DeleteAccount() {
  const me = useCurrentUser()
  const remove = useDeleteAccount()
  const [open, setOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [mismatch, setMismatch] = useState(false)

  const confirm = () => {
    const typed = email.trim().toLowerCase()
    setMismatch(typed !== me.email)
    if (typed === me.email) remove.mutate(typed)
  }

  return (
    <>
      <Button variant="quiet" onClick={() => setOpen(true)}>
        Elimina l’account
      </Button>
      {open && (
        <ConfirmDialog
          title="Eliminare l’account?"
          text="Spariscono la tua email e i tuoi accessi, e non si torna indietro. Le partite già giocate restano nelle classifiche degli amici come «Ex giocatore». I banconi che gestisci passano a chi c’è da più tempo."
          confirmLabel="Elimina per sempre"
          pending={remove.isPending}
          error={mismatch ? 'L’email non corrisponde.' : remove.error?.message}
          onConfirm={confirm}
          onClose={() => {
            remove.reset()
            setOpen(false)
            setEmail('')
            setMismatch(false)
          }}
        >
          <TextField
            label="Per confermare scrivi la tua email"
            type="email"
            autoComplete="off"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </ConfirmDialog>
      )}
    </>
  )
}
