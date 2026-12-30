import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import { codeSchema } from '../../../shared/api.ts'
import { Button } from '../../components/Button.tsx'
import { BackBar, BottomActions, Page, PageForm } from '../../components/Page.tsx'
import { TextField } from '../../components/TextField.tsx'

export function JoinPage() {
  const navigate = useNavigate()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string>()

  const submit = (event: FormEvent) => {
    event.preventDefault()
    // Chi incolla l'intero link d'invito va bene lo stesso.
    const parsed = codeSchema.safeParse(code.trim().split('/').at(-1))
    setError(parsed.error?.issues[0].message)
    if (parsed.success) navigate(`/invito/${parsed.data}`, { viewTransition: true })
  }

  return (
    <Page>
      <BackBar to="/" label="Torna ai gruppi" />
      <h1>Hai un codice?</h1>
      <PageForm onSubmit={submit}>
        <TextField
          label="Codice d’invito"
          placeholder="ABCD-EFGH"
          code
          value={code}
          onChange={(e) => setCode(e.target.value)}
          error={error}
          autoCapitalize="characters"
          enterKeyHint="go"
        />
        <BottomActions>
          <Button type="submit">Continua</Button>
        </BottomActions>
      </PageForm>
    </Page>
  )
}
