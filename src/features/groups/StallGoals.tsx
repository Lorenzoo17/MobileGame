import { Check } from 'lucide-react'
import type { CSSProperties } from 'react'
import { DECORATIONS, progressOf, type DecorationId } from '../../../shared/achievements.ts'
import type { GroupDto } from '../../../shared/api.ts'
import { useGroupGoals, useSetDecoration } from '../../api/hooks.ts'
import { ButtonLink } from '../../components/Button.tsx'
import { Decoration } from '../../components/Decoration.tsx'
import { FormError } from '../../components/FormError.tsx'
import { GROUP_TINT } from '../../styles/theme.ts'
import styles from './StallGoals.module.css'

/** Un pezzetto di tendone con la decorazione, per vederla prima di sceglierla. */
function Sample({ group, id }: { group: GroupDto; id: DecorationId | null }) {
  return (
    <span
      className={styles.sample}
      style={{ '--tint': GROUP_TINT[group.color] } as CSSProperties}
      data-decoration={id ?? undefined}
      aria-hidden="true"
    >
      <Decoration id={id} compact />
      <span className={styles.letter}>{group.name.slice(0, 1)}</span>
    </span>
  )
}

/**
 * I traguardi di squadra e le decorazioni che sbloccano.
 * Nella scheda Amici si guardano e basta; in "Gestisci il bancone" chi lo gestisce sceglie quella da mostrare.
 */
export function StallGoals({ group, editable, canManage }: { group: GroupDto; editable?: boolean; canManage?: boolean }) {
  const { data: goals } = useGroupGoals(group.id)
  const choose = useSetDecoration(group.id)
  if (!goals) return null
  const items = DECORATIONS.map((d) => ({ ...d, ...progressOf(goals.stats, d) }))
  const unlocked = items.filter((d) => d.done).length

  return (
    <section className={styles.section} aria-labelledby="traguardi">
      <header className={styles.header}>
        <h2 id="traguardi">{editable ? 'Decorazione' : 'Traguardi del bancone'}</h2>
        <p className={styles.count}>
          {unlocked} su {items.length}
        </p>
      </header>
      <p className={styles.intro}>
        {editable
          ? 'Si vede sul tendone, per tutti. Ogni traguardo raggiunto insieme ne sblocca una.'
          : 'Raggiungeteli insieme: ognuno sblocca una decorazione per il tendone.'}
      </p>
      <ul className={styles.list}>
        {editable && (
          <li>
            <label className={styles.item}>
              <input
                type="radio"
                name="decorazione"
                aria-label="Nessuna decorazione"
                checked={group.decoration === null}
                disabled={choose.isPending}
                onChange={() => choose.mutate(null)}
              />
              <Sample group={group} id={null} />
              <span className={styles.text}>
                <span className={styles.name}>Nessuna</span>
              </span>
            </label>
          </li>
        )}
        {items.map(({ id, name, how, value, target, done }) => {
          const body = (
            <>
              <Sample group={group} id={done ? id : null} />
              <span className={styles.text}>
                <span className={styles.name}>{name}</span>
                <span className={styles.how}>{how}</span>
              </span>
              {done ? (
                <span className={styles.done}>
                  <Check size={18} strokeWidth={3.5} aria-hidden="true" />
                  <span className="sr-only">Sbloccata</span>
                </span>
              ) : (
                <span className={styles.progress}>
                  {value}/{target}
                  <span className="sr-only"> per ora</span>
                </span>
              )}
            </>
          )
          return (
            <li key={id}>
              {editable ? (
                <label className={done ? styles.item : `${styles.item} ${styles.locked}`}>
                  <input
                    type="radio"
                    name="decorazione"
                    aria-label={done ? name : `${name}: ancora bloccata`}
                    checked={group.decoration === id}
                    disabled={!done || choose.isPending}
                    onChange={() => choose.mutate(id)}
                  />
                  {body}
                </label>
              ) : (
                <div className={done ? styles.item : `${styles.item} ${styles.locked}`}>{body}</div>
              )}
            </li>
          )
        })}
      </ul>
      <FormError message={choose.error?.message} />
      {canManage && unlocked > 0 && (
        <ButtonLink to={`/gruppi/${group.id}/bancone`} variant="secondary" viewTransition>
          Scegli la decorazione
        </ButtonLink>
      )}
    </section>
  )
}
