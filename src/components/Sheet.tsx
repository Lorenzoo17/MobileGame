import { X } from 'lucide-react'
import { useId, type ReactNode } from 'react'
import styles from './Sheet.module.css'
import { useDialog } from './useDialog.ts'

type Props = { title: string; children: ReactNode; onClose: () => void }

/** Una finestra che sale dal basso, a portata di pollice. Da mostrare solo quando serve: si apre appena compare. */
export function Sheet({ title, children, onClose }: Props) {
  const { ref, closing, close } = useDialog(onClose)
  const id = useId()

  return (
    <dialog
      ref={ref}
      className={closing ? `${styles.sheet} ${styles.closing}` : styles.sheet}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      // Toccando fuori dalla finestra (sullo sfondo scuro) si chiude.
      onClick={(event) => event.target === ref.current && close()}
    >
      <div className={styles.content}>
        <header className={styles.header}>
          <h2 id={id}>{title}</h2>
          <button type="button" className={styles.close} aria-label="Chiudi" onClick={close}>
            <X size={24} strokeWidth={2.75} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
