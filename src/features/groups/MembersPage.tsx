import { X } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { MAX_GROUP_MEMBERS, type PlayerDto } from '../../../shared/api.ts'
import { useLeaveGroup, useRemoveMember } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Button } from '../../components/Button.tsx'
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx'
import { useCurrentUser } from '../auth/RequireUser.tsx'
import { useOpenGroup } from './GroupLayout.tsx'
import { InvitePanel } from './InvitePanel.tsx'
import styles from './MembersPage.module.css'

export function MembersPage() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const navigate = useNavigate()
  const leave = useLeaveGroup(group.id)
  const remove = useRemoveMember(group.id)
  const [leaving, setLeaving] = useState(false)
  const [removing, setRemoving] = useState<PlayerDto | null>(null)

  const isOwner = group.ownerId === me.id
  const ownerName = group.members.find((m) => m.id === group.ownerId)?.name
  const isFull = group.members.length >= MAX_GROUP_MEMBERS

  const roleOf = (member: PlayerDto) =>
    [member.id === me.id && 'Tu', member.id === group.ownerId && 'Ha creato il gruppo'].filter(Boolean).join(' · ')

  return (
    <>
      {isOwner && !isFull && <InvitePanel group={group} />}

      <section className={styles.members} aria-labelledby="amici">
        <h2 id="amici">
          Nel gruppo: {group.members.length} su {MAX_GROUP_MEMBERS}
        </h2>
        <ul className={styles.list}>
          {group.members.map((member) => (
            <li key={member.id} className={styles.member}>
              <Avatar avatar={member.avatar} size={48} />
              <div className={styles.who}>
                <p className={styles.name}>{member.name}</p>
                {roleOf(member) && <p className={styles.role}>{roleOf(member)}</p>}
              </div>
              {isOwner && member.id !== me.id && (
                <button
                  type="button"
                  className={styles.remove}
                  aria-label={`Togli ${member.name} dal gruppo`}
                  onClick={() => setRemoving(member)}
                >
                  <X size={22} strokeWidth={2.75} />
                </button>
              )}
            </li>
          ))}
        </ul>
        {!isOwner && !isFull && <p>Per far entrare altri amici, chiedi a {ownerName}.</p>}
      </section>

      <div className={styles.leave}>
        <Button variant="quiet" onClick={() => setLeaving(true)}>
          {isOwner ? 'Elimina il gruppo' : 'Esci dal gruppo'}
        </Button>
      </div>

      {removing && (
        <ConfirmDialog
          title={`Togliere ${removing.name}?`}
          text="Non vedrà più il gruppo. Potrà rientrare solo con un invito valido."
          confirmLabel={`Togli ${removing.name}`}
          pending={remove.isPending}
          error={remove.error?.message}
          onConfirm={() => remove.mutate(removing.id, { onSuccess: () => setRemoving(null) })}
          onClose={() => {
            remove.reset()
            setRemoving(null)
          }}
        />
      )}
      {leaving && (
        <ConfirmDialog
          title={isOwner ? `Eliminare ${group.name}?` : `Uscire da ${group.name}?`}
          text={
            isOwner
              ? 'Sparisce per tutti, insieme ai punteggi. Non si può annullare.'
              : 'Per rientrare ti servirà un invito.'
          }
          confirmLabel={isOwner ? 'Elimina il gruppo' : 'Esci dal gruppo'}
          pending={leave.isPending}
          error={leave.error?.message}
          onConfirm={() =>
            leave.mutate(isOwner ? { type: 'delete' } : { type: 'leave', userId: me.id }, {
              onSuccess: () => navigate('/', { replace: true }),
            })
          }
          onClose={() => {
            leave.reset()
            setLeaving(false)
          }}
        />
      )}
    </>
  )
}
