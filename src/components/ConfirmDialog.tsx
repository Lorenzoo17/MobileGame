import type { ReactNode } from 'react'
import styles from './ConfirmDialog.module.css'
import { FormError } from './FormError.tsx'
import { useDialog } from './useDialog.ts'

type Props = {
  title: string
  text: string
  confirmLabel: string
  cancelLabel?: string
  pending: boolean
  error?: string
  onConfirm: () => void
  onClose: () => void
  /** Scelte in più, fra il testo e i pulsanti. */
  children?: ReactNode
}

/** Da mostrare solo quando serve: si apre da sola appena compare. */
export function ConfirmDialog({ title, text, confirmLabel, cancelLabel = 'Annulla', pending, error, onConfirm, onClose, children }: Props) {
  const { ref, closing, close } = useDialog(onClose)

  return (
    <dialog
      ref={ref}
      className={closing ? `${styles.dialog} ${styles.closing}` : styles.dialog}
      aria-labelledby="conferma-titolo"
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
    >
      <div className={styles.content}>
        <h2 id="conferma-titolo">{title}</h2>
        <p>{text}</p>
        {children}
        <FormError message={error} />
        <div className={styles.actions}>
          <button type="button" className={styles.confirm} disabled={pending} onClick={onConfirm}>
            {confirmLabel}
          </button>
          <button type="button" className={styles.cancel} onClick={close}>
            {cancelLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}
