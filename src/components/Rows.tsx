import { ChevronRight, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import type { GroupColor } from '../../shared/avatar.ts'
import { GROUP_TINT } from '../styles/theme.ts'
import styles from './Rows.module.css'

/** Un elenco di voci da toccare, in una scheda o, con plain, appoggiate sul fondo. */
export const Rows = ({ children, plain = false }: { children: ReactNode; plain?: boolean }) => (
  <ul className={plain ? styles.plain : styles.rows}>{children}</ul>
)

/** Il pallino del colore di un gruppo. */
export const Swatch = ({ color }: { color: GroupColor }) => <span className={styles.swatch} style={{ background: GROUP_TINT[color] }} />

type RowProps = {
  /** L'icona nel suo quadratino, o al suo posto un personaggio o un colore. */
  icon?: LucideIcon | ReactNode
  label: string
  detail?: ReactNode
}

const isIcon = (icon: RowProps['icon']): icon is LucideIcon => typeof icon === 'object' && icon !== null && 'render' in icon

function Body({ icon: Icon, label, detail }: RowProps) {
  return (
    <>
      {isIcon(Icon) ? (
        <span className={styles.icon} aria-hidden="true">
          <Icon size={22} strokeWidth={2.4} />
        </span>
      ) : (
        Icon
      )}
      <span className={styles.text}>
        <span className={styles.label}>{label}</span>
        {detail && <span className={styles.detail}>{detail}</span>}
      </span>
    </>
  )
}

type LinkRowProps = RowProps & {
  /** Qualcosa fra il testo e la freccia. */
  children?: ReactNode
  /** Per le azioni che tolgono qualcosa. */
  danger?: boolean
} & ({ to: string; state?: { back: string } } | { onClick: () => void })

/** Una voce che apre una pagina (to) o una finestra (onClick). */
export function LinkRow({ children, danger, ...props }: LinkRowProps) {
  const className = danger ? `${styles.row} ${styles.danger}` : styles.row
  const inside = (
    <>
      <Body {...props} />
      {children}
      <ChevronRight className={styles.chevron} size={20} strokeWidth={2.75} aria-hidden="true" />
    </>
  )
  return (
    <li>
      {'to' in props ? (
        <Link to={props.to} state={props.state} className={className} viewTransition>
          {inside}
        </Link>
      ) : (
        <button type="button" className={className} onClick={props.onClick}>
          {inside}
        </button>
      )}
    </li>
  )
}

type SwitchRowProps = RowProps & { checked: boolean; disabled?: boolean; onChange: (on: boolean) => void }

/** Una voce con l'interruttore: si tocca tutta la riga. */
export const SwitchRow = ({ checked, disabled, onChange, ...body }: SwitchRowProps) => (
  <li>
    <label className={styles.row}>
      <Body {...body} />
      <input
        type="checkbox"
        role="switch"
        className={styles.switch}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  </li>
)
