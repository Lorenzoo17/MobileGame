import { Ban, Store, UserRound, UserRoundMinus } from 'lucide-react'
import { useState } from 'react'
import { Navigate } from 'react-router'
import { MAX_GROUP_MEMBERS, type PlayerDto } from '../../../shared/api.ts'
import { useRemoveMember, useTransferGroup, useUnblock } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Button } from '../../components/Button.tsx'
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx'
import { FormError } from '../../components/FormError.tsx'
import { BackBar, Page } from '../../components/Page.tsx'
import { LinkRow, Rows } from '../../components/Rows.tsx'
import { Sheet } from '../../components/Sheet.tsx'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from './GroupLayout.tsx'
import styles from './ManageGroupPage.module.css'

type Action = 'transfer' | 'remove' | 'block'

const ASK: Record<Action, (name: string) => { title: string; text: string; confirmLabel: string }> = {
  transfer: (name) => ({
    title: `Passare il bancone a ${name}?`,
    text: 'Potrà invitare, togliere e bloccare. Tu resti nel gruppo.',
    confirmLabel: `Passalo a ${name}`,
  }),
  remove: (name) => ({
    title: `Togliere ${name}?`,
    text: 'Esce dal gruppo. Potrà rientrare con un invito.',
    confirmLabel: `Togli ${name}`,
  }),
  block: (name) => ({
    title: `Togliere e bloccare ${name}?`,
    text: 'Esce dal gruppo e non potrà rientrare, nemmeno con un invito. Puoi sbloccare da questa pagina.',
    confirmLabel: `Togli e blocca ${name}`,
  }),
}

/** Solo per chi gestisce il bancone: si tocca una persona e si sceglie cosa fare. In fondo, i bloccati. */
export function ManageMembersPage() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const transfer = useTransferGroup(group.id)
  const remove = useRemoveMember(group.id)
  const unblock = useUnblock(group.id)
  const [chosen, setChosen] = useState<PlayerDto | null>(null)
  const [action, setAction] = useState<Action | null>(null)
  const base = `/gruppi/${group.id}`

  // Chi non lo gestisce (o l'ha appena passato) torna agli amici.
  if (group.ownerId !== me.id) return <Navigate to={`${base}/amici`} replace />

  const others = group.members.filter((m) => m.id !== me.id)
  const work = action === 'transfer' ? transfer : remove
  const close = () => {
    transfer.reset()
    remove.reset()
    setAction(null)
    setChosen(null)
  }
  const confirm = () => {
    if (!chosen) return
    if (action === 'transfer') transfer.mutate(chosen.id, { onSuccess: close })
    else remove.mutate({ userId: chosen.id, block: action === 'block' }, { onSuccess: close })
  }

  return (
    <Page>
      <BackBar to={`${base}/amici`} label="Torna agli amici" title={group.name} />
      <header>
        <h1>Gestione membri</h1>
        <p className={styles.sub}>
          {others.length === 0
            ? 'Per ora ci sei solo tu: invita qualcuno dalla scheda Amici.'
            : `Siete ${group.members.length} su ${MAX_GROUP_MEMBERS}. Tocca una persona per scegliere cosa fare.`}
        </p>
      </header>

      {others.length > 0 && (
        <Rows>
          {others.map((member) => (
            <LinkRow
              key={member.id}
              icon={<Avatar avatar={member.avatar} size={42} />}
              label={member.name}
              onClick={() => setChosen(member)}
            />
          ))}
        </Rows>
      )}

      {group.blocked.length > 0 && (
        <section className={styles.section} aria-labelledby="bloccati">
          <h2 id="bloccati">Bloccati</h2>
          <ul className={styles.list}>
            {group.blocked.map((person) => (
              <li key={person.id} className={styles.row}>
                <Avatar avatar={person.avatar} size={42} />
                <span className={styles.name}>{person.name}</span>
                <Button variant="quiet" disabled={unblock.isPending} onClick={() => unblock.mutate(person.id)}>
                  Sblocca
                </Button>
              </li>
            ))}
          </ul>
          <FormError message={unblock.error?.message} />
        </section>
      )}

      {chosen && !action && (
        <Sheet title={chosen.name} onClose={close}>
          <Rows plain>
            <LinkRow icon={UserRound} label="Vedi il profilo" to={`${base}/amici/${chosen.id}`} state={{ back: `${base}/membri` }} />
            <LinkRow icon={Store} label="Passa il bancone" detail="Lo gestirà al posto tuo" onClick={() => setAction('transfer')} />
            <LinkRow
              icon={UserRoundMinus}
              label="Togli dal gruppo"
              detail="Potrà rientrare con un invito"
              danger
              onClick={() => setAction('remove')}
            />
            <LinkRow icon={Ban} label="Togli e blocca" detail="Non potrà più rientrare" danger onClick={() => setAction('block')} />
          </Rows>
        </Sheet>
      )}
      {chosen && action && (
        <ConfirmDialog
          {...ASK[action](chosen.name)}
          pending={work.isPending}
          error={work.error?.message}
          onConfirm={confirm}
          onClose={close}
        />
      )}
    </Page>
  )
}
