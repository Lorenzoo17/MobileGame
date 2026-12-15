import { useEffect, useState, type CSSProperties } from 'react'
import type { NotificationSettingsDto } from '../../../shared/api.ts'
import { useNotificationSettings, useSetGroupNotifications, useSetQuietHours } from '../../api/hooks.ts'
import { Button } from '../../components/Button.tsx'
import { FormError } from '../../components/FormError.tsx'
import { LoadError, Loading } from '../../components/Page.tsx'
import { disablePush, enablePush, pushState, type PushState } from '../../lib/push.ts'
import { GROUP_TINT } from '../../styles/theme.ts'
import styles from './Notifications.module.css'

const HOURS = Array.from({ length: 24 }, (_, h) => h)
const DEFAULT_QUIET = { from: 22 * 60, to: 8 * 60 }

const STATE_TEXT: Partial<Record<PushState, string>> = {
  unsupported: window.isSecureContext
    ? 'Questo browser non può ricevere notifiche.'
    : 'Le notifiche funzionano solo se l’app è aperta in HTTPS.',
  install: 'Su iPhone aggiungi prima l’app alla schermata Home (Condividi → Aggiungi alla schermata Home) e aprila da lì.',
  denied: 'Le hai bloccate per questo sito: per riattivarle cambia i permessi nelle impostazioni del browser.',
}

/** Questo telefono: riceve o no le notifiche. */
function ThisDevice({ publicKey }: { publicKey: string | null }) {
  const [state, setState] = useState<PushState | null>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string>()

  useEffect(() => {
    void pushState().then(setState)
  }, [])

  const run = async (work: () => Promise<PushState>) => {
    setPending(true)
    setError(undefined)
    try {
      setState(await work())
    } catch {
      setError('Non è stato possibile cambiare le notifiche. Riprova.')
    } finally {
      setPending(false)
    }
  }

  if (state === null) return null
  if (!publicKey) return <p className={styles.note}>Le notifiche non sono attive su questo server.</p>
  const blocked = STATE_TEXT[state]
  if (blocked) return <p className={styles.note}>{blocked}</p>

  return (
    <div className={styles.device}>
      {state === 'on' ? (
        <>
          <p className={styles.on}>Attive su questo telefono.</p>
          <Button variant="secondary" disabled={pending} onClick={() => run(async () => (await disablePush(), 'off'))}>
            Disattiva
          </Button>
        </>
      ) : (
        <>
          <p className={styles.note}>Ti avvisiamo quando si apre la sfida e tre ore prima che si chiuda, se non hai ancora giocato.</p>
          <Button disabled={pending} onClick={() => run(() => enablePush(publicKey))}>
            Attiva le notifiche
          </Button>
        </>
      )}
      <FormError message={error} />
    </div>
  )
}

function QuietHours({ quiet }: { quiet: NotificationSettingsDto['quiet'] }) {
  const save = useSetQuietHours()
  const hours = quiet ?? DEFAULT_QUIET
  const select = (which: 'from' | 'to', label: string) => (
    <select
      aria-label={label}
      value={Math.floor(hours[which] / 60)}
      disabled={!quiet || save.isPending}
      onChange={(e) => save.mutate({ ...hours, [which]: Number(e.target.value) * 60 })}
    >
      {HOURS.map((h) => (
        <option key={h} value={h}>
          {String(h).padStart(2, '0')}:00
        </option>
      ))}
    </select>
  )
  return (
    <div className={styles.quiet}>
      <label className={styles.check}>
        <input
          type="checkbox"
          checked={quiet !== null}
          disabled={save.isPending}
          onChange={(e) => save.mutate(e.target.checked ? DEFAULT_QUIET : null)}
        />
        Niente notifiche di notte
      </label>
      {quiet && (
        <p className={styles.hours}>
          dalle {select('from', 'Inizio')} alle {select('to', 'Fine')}
        </p>
      )}
      <FormError message={save.error?.message} />
    </div>
  )
}

function Groups({ groups }: { groups: NotificationSettingsDto['groups'] }) {
  const save = useSetGroupNotifications()
  if (groups.length === 0) return null
  return (
    <div className={styles.groups}>
      <ul>
        {groups.map((group) => (
          <li key={group.id} className={styles.group} style={{ '--swatch': GROUP_TINT[group.color] } as CSSProperties}>
            <span className={styles.name}>{group.name}</span>
            <span className={styles.toggles}>
              {(['open', 'reminder'] as const).map((kind) => (
                <label key={kind} className={styles.toggle}>
                  <input
                    type="checkbox"
                    checked={group[kind]}
                    disabled={save.isPending}
                    onChange={(e) => save.mutate({ id: group.id, [kind]: e.target.checked })}
                  />
                  {kind === 'open' ? 'Apertura' : 'Promemoria'}
                </label>
              ))}
            </span>
          </li>
        ))}
      </ul>
      <FormError message={save.error?.message} />
    </div>
  )
}

export function Notifications() {
  const { data, error, refetch } = useNotificationSettings()
  return (
    <section className={styles.section} aria-labelledby="notifiche">
      <h2 id="notifiche">Notifiche</h2>
      {data ? (
        <>
          <ThisDevice publicKey={data.publicKey} />
          <QuietHours quiet={data.quiet} />
          <Groups groups={data.groups} />
        </>
      ) : error ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : (
        <Loading />
      )}
    </section>
  )
}
