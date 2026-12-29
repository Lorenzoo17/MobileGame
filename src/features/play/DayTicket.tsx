import { Ticket } from 'lucide-react'
import type { CSSProperties, ReactNode } from 'react'
import styles from './DayTicket.module.css'

/** Il numero del biglietto è il giorno del mese: "N° 029". */
export const ticketNumber = (day: string) => `N° ${day.slice(8).padStart(3, '0')}`

/** Le colline, la staccionata e le scintille dietro al gioco. */
const Scenery = () => (
  <svg className={styles.scenery} viewBox="0 0 220 190" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
    <path d="M0 146c36-20 72-18 104-6s74 8 116-14v64H0z" fill="#f9bd5c" />
    <path d="M0 168c40-16 84-12 122-6s70 0 98-12v40H0z" fill="#ef9f4f" />
    <g fill="#fff8e6" stroke="#f3d9a4" strokeWidth="1">
      {[4, 18, 32, 182, 196, 210].map((x) => (
        <path key={x} d={`M${x} 176v-34l5-7 5 7v34z`} />
      ))}
      <path d="M0 149h48v6H0zM0 163h48v6H0zM178 149h48v6h-48zM178 163h48v6h-48z" />
    </g>
    <g fill="#fff8e6">
      {[
        [20, 40, 1],
        [64, 12, 0.8],
        [196, 30, 1.1],
        [30, 92, 0.7],
      ].map(([x, y, s]) => (
        <path key={x} d="M0-7 1.8-1.8 7 0 1.8 1.8 0 7-1.8 1.8-7 0-1.8-1.8z" transform={`translate(${x} ${y}) scale(${s})`} />
      ))}
    </g>
    <g fill="#ee7a4d">
      {[
        [44, 24, 0.6],
        [206, 62, 0.7],
        [12, 70, 0.55],
      ].map(([x, y, s]) => (
        <path key={x} d="M0-7 1.8-1.8 7 0 1.8 1.8 0 7-1.8 1.8-7 0-1.8-1.8z" transform={`translate(${x} ${y}) scale(${s})`} />
      ))}
    </g>
  </svg>
)

type Props = {
  eyebrow: string
  /** In alto a destra: di solito il numero del biglietto. */
  corner?: string
  title: string
  /** Sotto il titolo: il tempo che resta. */
  note?: ReactNode
  /** Il modellino del gioco, a destra sulle colline. */
  scene?: ReactNode
  /** Al posto del titolo grande: per i biglietti senza modellino. */
  top?: ReactNode
  children: ReactNode
}

/** Il biglietto della fiera: giallo sopra, carta sotto, con gli strappi ai lati dove si stacca. */
export function DayTicket({ eyebrow, corner, title, note, scene, top, children }: Props) {
  // Il titolo si stringe quanto basta perché la parola più lunga stia accanto al modellino.
  const longest = Math.max(...title.split(' ').map((word) => word.length))
  return (
    <article className={styles.ticket}>
      <div className={scene ? `${styles.top} ${styles.tall}` : styles.top}>
        {scene && <Scenery />}
        <header className={styles.eyebrow}>
          <Ticket size={20} strokeWidth={2.4} aria-hidden="true" />
          <span>{eyebrow}</span>
          {corner && <span className={styles.corner}>{corner}</span>}
        </header>
        {scene && (
          <div className={styles.scene} aria-hidden="true">
            {scene}
          </div>
        )}
        {top ?? (
          <div className={styles.name} style={{ '--letters': longest } as CSSProperties}>
            <h2>{title}</h2>
            {note}
          </div>
        )}
      </div>
      <div className={styles.stub}>{children}</div>
    </article>
  )
}
