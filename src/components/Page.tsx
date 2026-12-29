import { ArrowLeft } from 'lucide-react'
import { useRef, type ComponentProps, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ApiError } from '../api/http.ts'
import { SoundButton } from '../audio/SoundButton.tsx'
import { useSteadyTouch } from '../lib/useSteadyTouch.ts'
import { Button, ButtonLink } from './Button.tsx'
import cards from './Card.module.css'
import styles from './Page.module.css'

type PageProps = { children: ReactNode; /** Riempie esattamente lo schermo: per le partite. */ fill?: boolean }
export function Page({ children, fill = false }: PageProps) {
  const main = useRef<HTMLElement>(null)
  useSteadyTouch(main, fill)
  return (
    <main ref={main} className={fill ? `${styles.page} ${styles.fill}` : styles.page}>
      {children}
    </main>
  )
}

/** Modulo che riempie la pagina, con il pulsante in fondo. La validazione la fanno gli schemi condivisi. */
export const PageForm = (props: Omit<ComponentProps<'form'>, 'className'>) => (
  <form className={styles.form} noValidate {...props} />
)

/** Azioni principali, in fondo allo schermo: a portata di pollice. */
export const BottomActions = ({ children }: { children: ReactNode }) => <div className={styles.bottom}>{children}</div>

type BackBarProps = {
  to: string
  label: string
  title?: string
  /** L'altoparlante a destra: nelle partite. */
  sound?: boolean
  /** Un pulsante tondo a destra: CornerLink. */
  corner?: ReactNode
}
export function BackBar({ to, label, title, sound, corner }: BackBarProps) {
  return (
    // Fuori dalle partite (dove c'è l'altoparlante) la barra resta in alto mentre si scorre.
    <header className={sound ? styles.bar : `${styles.bar} ${cards.stuck}`}>
      <Link to={to} className={styles.back} aria-label={label} data-sound="back" viewTransition>
        <ArrowLeft size={24} strokeWidth={2.75} />
      </Link>
      {title && <p className={styles.barTitle}>{title}</p>}
      {sound && <SoundButton className={styles.sound} />}
      {corner}
    </header>
  )
}

/** Il pulsante tondo a destra della barra, che apre un'altra pagina. */
export const CornerLink = (props: Pick<ComponentProps<typeof Link>, 'to' | 'state' | 'aria-label' | 'children'>) => (
  <Link className={styles.sound} viewTransition {...props} />
)

export function Loading() {
  return (
    <div className={styles.center} role="status" aria-label="Caricamento">
      <div className={styles.dots}>
        <i /><i /><i />
      </div>
    </div>
  )
}

type LoadErrorProps = { error: Error; onRetry: () => void }
export function LoadError({ error, onRetry }: LoadErrorProps) {
  // Se la cosa cercata non esiste, riprovare non serve.
  const isGone = error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'VALIDATION')
  return (
    <div className={styles.center} role="alert">
      <p>{error.message}</p>
      {isGone ? (
        <ButtonLink to="/" variant="secondary" replace>
          Torna ai gruppi
        </ButtonLink>
      ) : (
        <Button variant="secondary" onClick={onRetry}>
          Riprova
        </Button>
      )}
    </div>
  )
}
