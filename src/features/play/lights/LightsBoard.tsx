import type { CSSProperties } from 'react'
import { Avatar } from '../../../components/Avatar.tsx'
import { AVATAR_FILL } from '../../../styles/theme.ts'
import { FACES } from './faces.ts'
import styles from './LightsBoard.module.css'

type Props = {
  /** La faccia accesa adesso, se c'è. */
  lit: number | null
  /** Se c'è, le facce si possono toccare. */
  onTap?: (face: number) => void
  small?: boolean
  /** La pulsantiera della partita a tutto schermo: cornice dorata, lampadine sopra e sotto, tasti in rilievo. */
  stage?: boolean
  label: string
}

/** L'insegna del tendone di notte: le facce spente, una che si accende; quando tocca a te, si toccano. */
export function LightsBoard({ lit, onTap, small = false, stage = false, label }: Props) {
  return (
    <div
      className={[styles.board, small && styles.small, stage && styles.stage, onTap && styles.ready].filter(Boolean).join(' ')}
      role="group"
      data-sound="none"
      aria-label={label}
    >
      <div className={styles.bulbs} aria-hidden="true" />
      {stage && <div className={`${styles.bulbs} ${styles.bulbsLow}`} aria-hidden="true" />}
      <div className={styles.grid}>
        {FACES.map((face, i) => (
          <button
            key={face.shape}
            type="button"
            className={i === lit ? `${styles.face} ${styles.lit}` : styles.face}
            style={{ '--glow': AVATAR_FILL[face.color] } as CSSProperties}
            disabled={!onTap}
            aria-label={face.name}
            onPointerDown={(event) => {
              // Al tocco, non al rilascio: con i lampi veloci ogni millisecondo conta.
              event.preventDefault()
              onTap?.(i)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onTap?.(i)
              }
            }}
          >
            <Avatar avatar={face} size={small ? 28 : 72} />
          </button>
        ))}
      </div>
    </div>
  )
}
