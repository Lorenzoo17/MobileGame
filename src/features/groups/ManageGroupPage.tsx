import { useState, type CSSProperties, type FormEvent } from 'react'
import { Navigate } from 'react-router'
import { updateGroupSchema } from '../../../shared/api.ts'
import { GROUP_COLORS, type GroupColor } from '../../../shared/avatar.ts'
import { useUpdateGroup } from '../../api/hooks.ts'
import { Button } from '../../components/Button.tsx'
import { FormError } from '../../components/FormError.tsx'
import { BackBar, Page, PageForm } from '../../components/Page.tsx'
import { TextField } from '../../components/TextField.tsx'
import { GROUP_TINT } from '../../styles/theme.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import colors from './CreateGroupPage.module.css'
import { useOpenGroup } from './GroupLayout.tsx'
import { StallGoals } from './StallGoals.tsx'

/** Solo per chi gestisce il bancone: nome, colore e decorazione. Le persone stanno in ManageMembersPage. */
export function ManageGroupPage() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const update = useUpdateGroup(group.id)
  const [name, setName] = useState(group.name)
  const [color, setColor] = useState<GroupColor>(group.color)
  const [invalid, setInvalid] = useState<string>()
  const back = `/gruppi/${group.id}/amici`

  // Chi non lo gestisce (o l'ha appena passato) torna agli amici.
  if (group.ownerId !== me.id) return <Navigate to={back} replace />

  const changed = name.trim() !== group.name || color !== group.color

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
    </Page>
  )
}
