import type { CSSProperties } from 'react'
import { hitsOf } from '../../../../shared/lights.ts'
import { Avatar } from '../../../components/Avatar.tsx'
import { FACES } from './faces.ts'
import styles from './Strip.module.css'

export type StripRow = { id: string; label: string; taps: number[]; color?: string }

type Props = {
  sequence: number[]
  rows: StripRow[]
  /** Il lampo sbagliato da tutti: quella faccia fa l'occhiolino. */
  wink?: number
}

/** La sequenza giusta e sotto i tocchi di ognuno, lampo per lampo: verde se giusto, corallo se sbagliato. */
export function Strip({ sequence, rows, wink }: Props) {
  const columns = { gridTemplateColumns: `3.2em repeat(${sequence.length}, minmax(0, 1fr))` } as CSSProperties
  return (
    <div className={styles.strip}>
      <div className={styles.row} style={columns} aria-label={`La sequenza: ${sequence.map((f) => FACES[f]!.name).join(', ')}`}>
        <span className={styles.label}>Giusta</span>
        {sequence.map((face, i) => (
          <span key={i} className={i === wink ? `${styles.cell} ${styles.wink}` : styles.cell}>
            <Avatar avatar={FACES[face]!} size={26} />
          </span>
        ))}
      </div>
      {rows.map(({ id, label, taps, color }) => {
        const hits = hitsOf(sequence, taps)
        return (
          <div
            key={id}
            className={styles.row}
            style={columns}
            aria-label={`${label}: ${hits.filter(Boolean).length} giuste su ${sequence.length}`}
          >
            <span className={styles.label}>
              {color && <i style={{ background: color }} />}
              <span className={styles.name}>{label}</span>
            </span>
            {sequence.map((_, i) => {
              const face = taps[i]
              return face === undefined ? (
                <span key={i} className={`${styles.cell} ${styles.empty}`} />
              ) : (
                <span key={i} className={`${styles.cell} ${hits[i] ? styles.hit : styles.miss}`}>
                  <Avatar avatar={FACES[face]!} size={26} />
                </span>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}
