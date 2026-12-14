import { useEffect, useRef } from 'react'
import styles from './ConfirmDialog.module.css'
import { FormError } from './FormError.tsx'

type Props = {
  title: string
  text: string
  confirmLabel: string
  cancelLabel?: string
  pending: boolean
  error?: string
  onConfirm: () => void
  onClose: () => void
}

/** Da mostrare solo quando serve: si apre da sola appena compare. */
export function ConfirmDialog({ title, text, confirmLabel, cancelLabel = 'Annulla', pending, error, onConfirm, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      aria-labelledby="conferma-titolo"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      <div className={styles.content}>
        <h2 id="conferma-titolo">{title}</h2>
        <p>{text}</p>
        <FormError message={error} />
        <div className={styles.actions}>
          <button type="button" className={styles.confirm} disabled={pending} onClick={onConfirm}>
            {confirmLabel}
          </button>
          <button type="button" className={styles.cancel} onClick={onClose}>
            {cancelLabel}
          </button>
        </div>
      </div>
    </dialog>
  )
}
