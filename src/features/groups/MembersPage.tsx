import { Store, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { MAX_GROUP_MEMBERS, type PlayerDto } from '../../../shared/api.ts'
import { useLeaveGroup } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Button } from '../../components/Button.tsx'
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx'
import { LinkRow, Rows } from '../../components/Rows.tsx'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from './GroupLayout.tsx'
import { InvitePanel } from './InvitePanel.tsx'
import styles from './MembersPage.module.css'
import { StallGoals } from './StallGoals.tsx'

export function MembersPage() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const navigate = useNavigate()
  const leave = useLeaveGroup(group.id)
  const [leaving, setLeaving] = useState(false)

  const isOwner = group.ownerId === me.id
  const ownerName = group.members.find((m) => m.id === group.ownerId)?.name
  const isFull = group.members.length >= MAX_GROUP_MEMBERS

  const roleOf = (member: PlayerDto) =>
    [member.id === me.id && 'Tu', member.id === group.ownerId && 'Gestisce il bancone'].filter(Boolean).join(' · ')

  return (
    <>
      {isOwner && !isFull && <InvitePanel group={group} />}

      <section className={styles.members} aria-labelledby="amici">
        <h2 id="amici">
          Nel gruppo: {group.members.length} su {MAX_GROUP_MEMBERS}
        </h2>
        <ul>
          {group.members.map((member) => (
            <li key={member.id} className={styles.member}>
              <Link
                to={member.id === me.id ? `/gruppi/${group.id}/profilo` : `/gruppi/${group.id}/amici/${member.id}`}
                state={{ back: `/gruppi/${group.id}/amici` }}
                className={styles.open}
                aria-label={member.id === me.id ? 'Il tuo profilo' : `Profilo di ${member.name}`}
                viewTransition
              >
                <Avatar avatar={member.avatar} size={48} />
                <div className={styles.who}>
                  <p className={styles.name}>{member.name}</p>
                  {roleOf(member) && <p className={styles.role}>{roleOf(member)}</p>}
                </div>
              </Link>
            </li>
          ))}
        </ul>
        {!isOwner && !isFull && <p>Per far entrare altri amici, chiedi a {ownerName}.</p>}
      </section>

      {isOwner && (
        <Rows>
          <LinkRow to={`/gruppi/${group.id}/membri`} icon={UsersRound} label="Gestione membri" detail="Togli, blocca o passa il bancone" />
          <LinkRow to={`/gruppi/${group.id}/bancone`} icon={Store} label="Il bancone" detail="Nome, colore e decorazione" />
        </Rows>
      )}

      <StallGoals group={group} />

      <div className={styles.leave}>
        <Button variant="quiet" onClick={() => setLeaving(true)}>
          {isOwner ? 'Elimina il gruppo' : 'Esci dal gruppo'}
        </Button>
      </div>

      {leaving && (
        <ConfirmDialog
          title={isOwner ? `Eliminare ${group.name}?` : `Uscire da ${group.name}?`}
          text={
            isOwner
              ? 'Sparisce per tutti, insieme ai gettoni. Non si può annullare. Per uscire senza eliminarlo, prima passa il bancone a qualcun altro.'
              : 'Per rientrare ti servirà un invito.'
          }
          confirmLabel={isOwner ? 'Elimina il gruppo' : 'Esci dal gruppo'}
          pending={leave.isPending}
          error={leave.error?.message}
          onConfirm={() =>
            leave.mutate(isOwner ? { type: 'delete' } : { type: 'leave', userId: me.id }, {
              onSuccess: () => navigate('/', { replace: true, viewTransition: true }),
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
