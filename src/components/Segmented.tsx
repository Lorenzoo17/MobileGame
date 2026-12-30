import type { CSSProperties } from 'react'
import styles from './Segmented.module.css'

type Props<T extends string> = {
  label: string
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
}

/** Due o tre scelte una accanto all'altra: quella attiva ha il colore del gruppo. */
export const Segmented = <T extends string>({ label, value, options, onChange }: Props<T>) => (
  <div
    className={styles.group}
    role="group"
    aria-label={label}
    style={{ '--count': options.length, '--at': options.findIndex((o) => o.value === value) } as CSSProperties}
  >
    {options.map((option) => (
      <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
        {option.label}
      </button>
    ))}
  </div>
)
