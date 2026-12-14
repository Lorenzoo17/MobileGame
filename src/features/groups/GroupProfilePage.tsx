import { useState, type FormEvent } from 'react'
import { memberSchema } from '../../../shared/api.ts'
import { useRenameMe } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Button, ButtonLink } from '../../components/Button.tsx'
import { BackBar, BottomActions, Page, PageForm } from '../../components/Page.tsx'
import { TextField } from '../../components/TextField.tsx'
import { useCurrentUser } from '../auth/RequireUser.tsx'
import { useOpenGroup } from './GroupLayout.tsx'
import styles from './GroupProfilePage.module.css'

/** Come mi vedono in questo gruppo. Il personaggio invece è lo stesso ovunque. */
export function GroupProfilePage() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const rename = useRenameMe(group.id)
  const current = group.members.find((m) => m.id === me.id)?.name ?? ''
  const [name, setName] = useState(current)
  const [invalid, setInvalid] = useState<string>()
  const home = `/gruppi/${group.id}`

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const input = memberSchema.safeParse({ name })
    setInvalid(input.error?.issues[0].message)
    if (input.success) rename.mutate(input.data, { onSuccess: () => setName(input.data.name) })
  }

  return (
    <Page>
      <BackBar to={home} label="Torna al gruppo" title={group.name} />
      <div className={styles.hero}>
        <Avatar avatar={me.avatar} size={148} />
        <ButtonLink to={`${home}/personaggio`} variant="quiet">
          Cambia personaggio
        </ButtonLink>
      </div>
      <PageForm onSubmit={submit}>
        <TextField
          label="Il tuo nome in questo gruppo"
          value={name}
          onChange={(e) => {
            setName(e.target.value)
            rename.reset()
          }}
          error={invalid ?? rename.error?.message}
          maxLength={16}
          enterKeyHint="done"
        />
        <p>Negli altri gruppi puoi averne uno diverso. Il personaggio invece è lo stesso ovunque.</p>
        {rename.isSuccess && <p role="status">Fatto: qui ora ti chiami {current}.</p>}
        <BottomActions>
          <Button type="submit" disabled={rename.isPending || name.trim() === current}>
            Salva il nome
          </Button>
        </BottomActions>
      </PageForm>
    </Page>
  )
}
