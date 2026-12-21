import { useEffect } from 'react'
import { play } from '../audio/engine.ts'
import styles from './FormError.module.css'

type Props = { message?: string; id?: string }

export function FormError({ message, id }: Props) {
  useEffect(() => {
    if (message) play('ui.error')
  }, [message])
  if (!message) return null
  return (
    <p id={id} role="alert" className={styles.error}>
      {message}
    </p>
  )
}
