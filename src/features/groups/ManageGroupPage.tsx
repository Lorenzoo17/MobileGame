import { useState, type CSSProperties, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { updateGroupSchema, type PlayerDto } from '../../../shared/api.ts'
import { GROUP_COLORS, type GroupColor } from '../../../shared/avatar.ts'
import { useTransferGroup, useUnblock, useUpdateGroup } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Button } from '../../components/Button.tsx'
import { ConfirmDialog } from '../../components/ConfirmDialog.tsx'
import { FormError } from '../../components/FormError.tsx'
import { BackBar, Page, PageForm } from '../../components/Page.tsx'
import { TextField } from '../../components/TextField.tsx'
import { GROUP_TINT } from '../../styles/theme.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import colors from './CreateGroupPage.module.css'
import { useOpenGroup } from './GroupLayout.tsx'
import styles from './ManageGroupPage.module.css'
import { StallGoals } from './StallGoals.tsx'

/** Solo per chi gestisce il bancone: nome, colore, passaggio ad altri, sblocchi. */
export function ManageGroupPage() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const update = useUpdateGroup(group.id)
  const transfer = useTransferGroup(group.id)
  const unblock = useUnblock(group.id)
  const [name, setName] = useState(group.name)
  const [color, setColor] = useState<GroupColor>(group.color)
  const [invalid, setInvalid] = useState<string>()
  const [heir, setHeir] = useState<PlayerDto | null>(null)
  const [confirming, setConfirming] = useState(false)
  const back = `/gruppi/${group.id}/amici`

  // Chi non lo gestisce (o l'ha appena passato) torna agli amici.
  if (group.ownerId !== me.id) return <Navigate to={back} replace />

  const changed = name.trim() !== group.name || color !== group.color
  const others = group.members.filter((m) => m.id !== me.id)

  const save = (event: FormEvent) => {
    event.preventDefault()
    const input = updateGroupSchema.safeParse({ name, color })
    setInvalid(input.error?.issues[0].message)
    if (input.success) update.mutate(input.data)
  }

  return (
    <Page>
      <BackBar to={back} label="Torna agli amici" title={group.name} />
      <h1>Il bancone</h1>

      <PageForm onSubmit={save}>
        <TextField
          label="Nome"
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            update.reset()
          }}
          error={invalid}
          maxLength={24}
          enterKeyHint="done"
        />
        <fieldset className={colors.colors}>
          <legend>Colore</legend>
          {GROUP_COLORS.map((option) => (
            <label key={option} className={colors.color} style={{ '--swatch': GROUP_TINT[option] } as CSSProperties}>
              <input
                type="radio"
                name="color"
                aria-label={option}
                checked={color === option}
                onChange={() => {
                  setColor(option)
                  update.reset()
                }}
              />
            </label>
          ))}
        </fieldset>
        <FormError message={update.error?.message} />
        {update.isSuccess && !changed && <p role="status">Salvato.</p>}
        <Button type="submit" disabled={!changed || update.isPending}>
          Salva
        </Button>
      </PageForm>

      <StallGoals group={group} editable />

      {others.length > 0 && (
        <section className={styles.section} aria-labelledby="passa">
          <h2 id="passa">Passa il bancone</h2>
          <ul className={styles.list}>
            {others.map((member) => (
              <li key={member.id}>
                <label className={styles.choice}>
                  <input
                    type="radio"
                    name="erede"
                    checked={heir?.id === member.id}
                    onChange={() => setHeir(member)}
                  />
                  <Avatar avatar={member.avatar} size={40} />
                  <span className={styles.name}>{member.name}</span>
                </label>
              </li>
            ))}
          </ul>
          <Button variant="secondary" disabled={!heir} onClick={() => setConfirming(true)}>
            {heir ? `Passalo a ${heir.name}` : 'Scegli a chi passarlo'}
          </Button>
        </section>
      )}

      {group.blocked.length > 0 && (
        <section className={styles.section} aria-labelledby="bloccati">
          <h2 id="bloccati">Bloccati</h2>
          <ul className={styles.list}>
            {group.blocked.map((person) => (
              <li key={person.id} className={styles.row}>
                <Avatar avatar={person.avatar} size={40} />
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

      {confirming && heir && (
        <ConfirmDialog
          title={`Passare il bancone a ${heir.name}?`}
          text="Potrà invitare, togliere e bloccare. Tu resti nel gruppo."
          confirmLabel={`Passalo a ${heir.name}`}
          pending={transfer.isPending}
          error={transfer.error?.message}
          onConfirm={() => transfer.mutate(heir.id, { onSuccess: () => setConfirming(false) })}
          onClose={() => {
            transfer.reset()
            setConfirming(false)
          }}
        />
      )}
    </Page>
  )
}
