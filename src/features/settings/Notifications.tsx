import { Bell, Clock, Moon, Users } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { NotificationSettingsDto } from '../../../shared/api.ts'
import { useNotificationSettings, useSetGroupNotifications, useSetQuietHours } from '../../api/hooks.ts'
import { FormError } from '../../components/FormError.tsx'
import { LoadError, Loading } from '../../components/Page.tsx'
import { LinkRow, Rows, Swatch, SwitchRow } from '../../components/Rows.tsx'
import { Sheet } from '../../components/Sheet.tsx'
import { disablePush, enablePush, pushState, type PushState } from '../../lib/push.ts'
import styles from './Notifications.module.css'

const HOURS = Array.from({ length: 24 }, (_, h) => h)
const DEFAULT_QUIET = { from: 22 * 60, to: 8 * 60 }
const hourText = (minute: number) => `${String(Math.floor(minute / 60)).padStart(2, '0')}:00`

const STATE_TEXT: Partial<Record<PushState, string>> = {
  unsupported: window.isSecureContext
    ? 'Questo browser non può ricevere notifiche.'
    : 'Le notifiche funzionano solo se l’app è aperta in HTTPS.',
  install: 'Su iPhone aggiungi prima l’app alla schermata Home (Condividi → Aggiungi alla schermata Home) e aprila da lì.',
  denied: 'Le hai bloccate per questo sito: per riattivarle cambia i permessi nelle impostazioni del browser.',
}

/** Questo telefono: riceve o no le notifiche. Se non può, la riga dice perché. */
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

  const problem = publicKey ? state && STATE_TEXT[state] : 'Le notifiche non sono attive su questo server.'
  return (
    <>
      <SwitchRow
        icon={Bell}
        label="Avvisi di sfida"
        detail={problem ?? 'Quando apre e prima che chiuda'}
        checked={state === 'on'}
        disabled={state === null || pending || Boolean(problem)}
        onChange={(on) => void run(on ? () => enablePush(publicKey!) : async () => (await disablePush(), 'off'))}
      />
      <Problem message={error} />
    </>
  )
}

/** Un errore, come una riga in più. */
const Problem = ({ message }: { message?: string }) =>
  message && (
    <li>
      <FormError message={message} />
    </li>
  )

function QuietHours({ quiet, onClose }: { quiet: { from: number; to: number }; onClose: () => void }) {
  const save = useSetQuietHours()
  const select = (which: 'from' | 'to', label: string) => (
    <label className={styles.hour}>
      {label}
      <select
        value={Math.floor(quiet[which] / 60)}
        disabled={save.isPending}
        onChange={(e) => save.mutate({ ...quiet, [which]: Number(e.target.value) * 60 })}
      >
        {HOURS.map((h) => (
          <option key={h} value={h}>
            {hourText(h * 60)}
          </option>
        ))}
      </select>
    </label>
  )
  return (
    <Sheet title="Fascia silenziosa" onClose={onClose}>
      <p className={styles.note}>In queste ore il telefono non riceve avvisi. Quello di apertura arriva alla fine.</p>
      <div className={styles.hours}>
        {select('from', 'Dalle')}
        {select('to', 'Alle')}
      </div>
      <FormError message={save.error?.message} />
    </Sheet>
  )
}

function Groups({ groups, onClose }: { groups: NotificationSettingsDto['groups']; onClose: () => void }) {
  const save = useSetGroupNotifications()
  return (
    <Sheet title="Avvisi per gruppo" onClose={onClose}>
      <FormError message={save.error?.message} />
      {groups.map((group) => (
        <section key={group.id} className={styles.group} aria-labelledby={`avvisi-${group.id}`}>
          <h3 id={`avvisi-${group.id}`} className={styles.name}>
            <Swatch color={group.color} />
            {group.name}
          </h3>
          <Rows plain>
            <SwitchRow
              label="Apertura"
              detail="Quando esce la sfida"
              checked={group.open}
              disabled={save.isPending}
              onChange={(open) => save.mutate({ id: group.id, open })}
            />
            <SwitchRow
              label="Promemoria"
              detail="Tre ore prima che chiuda"
              checked={group.reminder}
              disabled={save.isPending}
              onChange={(reminder) => save.mutate({ id: group.id, reminder })}
            />
          </Rows>
        </section>
      ))}
    </Sheet>
  )
}

export function Notifications() {
  const { data, error, refetch } = useNotificationSettings()
  const save = useSetQuietHours()
  const [open, setOpen] = useState<'hours' | 'groups' | null>(null)
  if (!data) return error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />

  const { quiet, groups } = data
  const active = groups.filter((g) => g.open || g.reminder).length
  return (
    <>
      <Rows>
        <ThisDevice publicKey={data.publicKey} />
        <SwitchRow
          icon={Moon}
          label="Silenzio notturno"
          checked={quiet !== null}
          disabled={save.isPending}
          onChange={(on) => save.mutate(on ? DEFAULT_QUIET : null)}
        />
        <Problem message={save.error?.message} />
        {quiet && (
          <LinkRow
            icon={Clock}
            label="Fascia silenziosa"
            detail={`${hourText(quiet.from)} – ${hourText(quiet.to)}`}
            onClick={() => setOpen('hours')}
          />
        )}
        {groups.length > 0 && (
          <LinkRow
            icon={Users}
            label="Avvisi per gruppo"
            detail={active === 0 ? 'Tutti spenti' : active === 1 ? '1 gruppo attivo' : `${active} gruppi attivi`}
            onClick={() => setOpen('groups')}
          />
        )}
      </Rows>
      {open === 'hours' && quiet && <QuietHours quiet={quiet} onClose={() => setOpen(null)} />}
      {open === 'groups' && <Groups groups={groups} onClose={() => setOpen(null)} />}
    </>
  )
}
