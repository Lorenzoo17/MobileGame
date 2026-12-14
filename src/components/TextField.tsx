import { useId, type ComponentProps } from 'react'
import { FormError } from './FormError.tsx'
import styles from './TextField.module.css'

type Props = Omit<ComponentProps<'input'>, 'id' | 'className'> & {
  label: string
  error?: string
  /** Per i codici: maiuscole e lettere distanziate. */
  code?: boolean
}

export function TextField({ label, error, code, ...props }: Props) {
  const id = useId()
  const errorId = `${id}-errore`
  return (
    <div className={styles.field}>
      <label htmlFor={id} className={styles.label}>
        {label}
      </label>
      <input
        id={id}
        className={code ? `${styles.input} ${styles.code}` : styles.input}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        {...props}
      />
      <FormError id={errorId} message={error} />
    </div>
  )
}
