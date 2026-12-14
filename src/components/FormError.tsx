import styles from './FormError.module.css'

type Props = { message?: string; id?: string }

export function FormError({ message, id }: Props) {
  if (!message) return null
  return (
    <p id={id} role="alert" className={styles.error}>
      {message}
    </p>
  )
}
