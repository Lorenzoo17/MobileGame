import { X } from 'lucide-react'
import { useEffect, useId, useRef, type ReactNode } from 'react'
import styles from './Sheet.module.css'

type Props = { title: string; children: ReactNode; onClose: () => void }

/** Una finestra che sale dal basso, a portata di pollice. Da mostrare solo quando serve: si apre appena compare. */
export function Sheet({ title, children, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className={styles.sheet}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      // Toccando fuori dalla finestra (sullo sfondo scuro) si chiude.
      onClick={(event) => event.target === ref.current && onClose()}
    >
      <div className={styles.content}>
        <header className={styles.header}>
          <h2 id={id}>{title}</h2>
          <button type="button" className={styles.close} aria-label="Chiudi" onClick={onClose}>
            <X size={24} strokeWidth={2.75} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
