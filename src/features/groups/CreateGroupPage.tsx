import { useState, type CSSProperties, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { createGroupSchema } from '../../../shared/api.ts'
import { GROUP_COLORS, type GroupColor } from '../../../shared/avatar.ts'
import { useCreateGroup } from '../../api/hooks.ts'
import { Button } from '../../components/Button.tsx'
import { FormError } from '../../components/FormError.tsx'
import { BackBar, BottomActions, Page, PageForm } from '../../components/Page.tsx'
import { TextField } from '../../components/TextField.tsx'
import { GROUP_TINT, useGroupTheme } from '../../styles/theme.ts'
import { useCurrentUser } from '../auth/RequireUser.tsx'
import styles from './CreateGroupPage.module.css'

export function CreateGroupPage() {
  const me = useCurrentUser()
  const navigate = useNavigate()
  const create = useCreateGroup()
  const [name, setName] = useState('')
  const [color, setColor] = useState<GroupColor>('lampone')
  const [memberName, setMemberName] = useState(me.lastName ?? '')
  const [invalid, setInvalid] = useState<{ name?: string; memberName?: string }>({})
  useGroupTheme(color)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const { timeZone } = Intl.DateTimeFormat().resolvedOptions()
    const input = createGroupSchema.safeParse({ name, color, memberName, timeZone })
    const errorOf = (field: string) => input.error?.issues.find((issue) => issue.path[0] === field)?.message
    setInvalid({ name: errorOf('name'), memberName: errorOf('memberName') })
    if (!input.success) return
    create.mutate(input.data, {
      // Subito alla pagina degli amici: il passo successivo è invitare.
      onSuccess: (group) => navigate(`/gruppi/${group.id}/amici`, { replace: true }),
    })
  }

  return (
    <Page>
      <BackBar to="/" label="Torna ai gruppi" />
      <h1>Nuovo gruppo</h1>
      <PageForm onSubmit={submit}>
        <TextField
          label="Nome del gruppo"
          placeholder="Quelli del calcetto"
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={invalid.name}
          maxLength={24}
          enterKeyHint="next"
        />
        <TextField
          label="Il tuo nome nel gruppo"
          placeholder="Come ti chiamano gli amici"
          value={memberName}
          onChange={(e) => setMemberName(e.target.value)}
          error={invalid.memberName}
          maxLength={16}
          enterKeyHint="done"
        />
        <fieldset className={styles.colors}>
          <legend>Colore</legend>
          {GROUP_COLORS.map((option) => (
            <label key={option} className={styles.color} style={{ '--swatch': GROUP_TINT[option] } as CSSProperties}>
              <input
                type="radio"
                name="color"
                aria-label={option}
                checked={color === option}
                onChange={() => setColor(option)}
              />
            </label>
          ))}
        </fieldset>
        <BottomActions>
          <FormError message={create.error?.message} />
          <Button type="submit" disabled={create.isPending}>
            Crea il gruppo
          </Button>
        </BottomActions>
      </PageForm>
    </Page>
  )
}
