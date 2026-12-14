import { useState } from 'react'
import type { GroupDto } from '../../../shared/api.ts'
import { useRenewInvite } from '../../api/hooks.ts'
import { Button } from '../../components/Button.tsx'
import { FormError } from '../../components/FormError.tsx'
import { formatCode, formatDate } from '../../lib/format.ts'
import { shareLink } from '../../lib/share.ts'
import styles from './InvitePanel.module.css'

const NOTICE = {
  shared: '',
  copied: 'Link copiato. Incollalo nella chat del gruppo.',
  failed: 'Non riesco a copiare il link. Detta il codice qui sopra.',
}

/** Solo per chi ha creato il gruppo: il server non manda il codice agli altri. */
export function InvitePanel({ group }: { group: GroupDto }) {
  const renew = useRenewInvite(group.id)
  const [notice, setNotice] = useState('')
  const { invite } = group

  const share = async () => {
    if (!invite) return
    const url = `${location.origin}/invito/${invite.code}`
    setNotice(NOTICE[await shareLink(`Entra in “${group.name}” e gioca con noi`, url)])
  }

  return (
    <section className={styles.panel} aria-labelledby="invita">
      <h2 id="invita">Invita gli amici</h2>
      {invite ? (
        <>
          <p className={styles.code}>{formatCode(invite.code)}</p>
          <p>Vale fino al {formatDate(invite.expiresAt)}.</p>
          <Button onClick={() => void share()}>Manda l’invito</Button>
        </>
      ) : (
        <p>L’ultimo invito è scaduto.</p>
      )}
      {notice && <p role="status">{notice}</p>}
      <FormError message={renew.error?.message} />
      <Button
        variant={invite ? 'quiet' : 'primary'}
        disabled={renew.isPending}
        onClick={() => {
          setNotice('')
          renew.mutate()
        }}
      >
        {invite ? 'Annulla e cambia codice' : 'Crea un nuovo invito'}
      </Button>
    </section>
  )
}
