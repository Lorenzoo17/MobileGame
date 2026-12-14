import { useState, type FormEvent } from 'react'
import { Navigate, useLocation } from 'react-router'
import { emailSchema, loginCodeSchema } from '../../../shared/api.ts'
import { useLogin, useMe, useRequestCode } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Button } from '../../components/Button.tsx'
import { FormError } from '../../components/FormError.tsx'
import { TextField } from '../../components/TextField.tsx'
import styles from './LoginPage.module.css'

/** Primo passo: a chi mandare il codice. */
function EmailStep({ initial, onSent }: { initial: string; onSent: (email: string) => void }) {
  const request = useRequestCode()
  const [email, setEmail] = useState(initial)
  const [invalid, setInvalid] = useState<string>()

  const validEmail = () => {
    const parsed = emailSchema.safeParse(email)
    setInvalid(parsed.error?.issues[0].message)
    return parsed.data
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const address = validEmail()
    if (address) request.mutate({ email: address }, { onSuccess: () => onSent(address) })
  }

  /** Per chi ha chiuso la pagina dopo aver ricevuto il codice. */
  const skipToCode = () => {
    const address = validEmail()
    if (address) onSent(address)
  }

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <TextField
        label="La tua email"
        placeholder="nome@esempio.it"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={invalid ?? request.error?.message}
        enterKeyHint="send"
      />
      <Button type="submit" disabled={request.isPending}>
        Mandami il codice
      </Button>
      <div className={styles.links}>
        <Button variant="quiet" onClick={skipToCode}>
          Ho già un codice
        </Button>
      </div>
      <p>Niente password: ti arriva un codice da 6 cifre. La tua email non la vede nessun altro.</p>
    </form>
  )
}

/** Secondo passo: dimostrare di leggere quell'email. */
function CodeStep({ email, onChangeEmail }: { email: string; onChangeEmail: () => void }) {
  const login = useLogin()
  const resend = useRequestCode()
  const [code, setCode] = useState('')
  const [invalid, setInvalid] = useState<string>()

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const parsed = loginCodeSchema.safeParse(code)
    setInvalid(parsed.error?.issues[0].message)
    if (parsed.success) login.mutate({ email, code: parsed.data })
  }

  return (
    <form className={styles.form} onSubmit={submit} noValidate>
      <p>
        Scrivi il codice arrivato a <strong className={styles.email}>{email}</strong>. Vale 10 minuti e una volta sola; se
        non lo vedi, guarda nello spam.
      </p>
      {import.meta.env.DEV && <p>Stai sviluppando: se non hai impostato SMTP_URL, il codice è nel terminale del server.</p>}
      <TextField
        label="Codice"
        placeholder="000000"
        code
        autoFocus
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={10}
        value={code}
        onChange={(e) => setCode(e.target.value)}
        error={invalid ?? login.error?.message}
        enterKeyHint="go"
      />
      <Button type="submit" disabled={login.isPending}>
        Entra
      </Button>
      <FormError message={resend.error?.message} />
      {resend.isSuccess && <p role="status">Codice nuovo inviato. Quello di prima non vale più.</p>}
      <div className={styles.links}>
        <Button variant="quiet" disabled={resend.isPending} onClick={() => resend.mutate({ email })}>
          Manda un altro codice
        </Button>
        <Button variant="quiet" onClick={onChangeEmail}>
          Cambia email
        </Button>
      </div>
    </form>
  )
}

export function LoginPage() {
  const { data: me } = useMe()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)

  if (me) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from ?? '/'} replace />
  }

  return (
    <main className={styles.page}>
      <div className={styles.top}>
        <div>
          <h1 className={styles.title}>
            Tocca
            <br />a te
          </h1>
          <p className={styles.claim}>Una sfida al giorno con i tuoi amici.</p>
        </div>
        {sent ? (
          <CodeStep email={email} onChangeEmail={() => setSent(false)} />
        ) : (
          <EmailStep
            initial={email}
            onSent={(address) => {
              setEmail(address)
              setSent(true)
            }}
          />
        )}
      </div>
      <div className={styles.crowd} aria-hidden="true">
        <Avatar avatar={{ shape: 'fantasma', color: 'menta' }} size={138} />
        <Avatar avatar={{ shape: 'fiore', color: 'corallo' }} size={168} />
        <Avatar avatar={{ shape: 'quadro', color: 'cielo' }} size={134} />
        <Avatar avatar={{ shape: 'tondo', color: 'sole' }} size={158} />
      </div>
    </main>
  )
}
