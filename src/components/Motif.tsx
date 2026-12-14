import { useId } from 'react'
import type { AvatarShape, GroupColor } from '../../shared/avatar.ts'
import { silhouetteOf } from './Avatar.tsx'
import styles from './Motif.module.css'

/** Ogni colore di gruppo ha il suo motivo, fatto con la sagoma di un personaggio. */
const SHAPES: Record<GroupColor, AvatarShape> = {
  viola: 'fiore',
  petrolio: 'goccia',
  cobalto: 'fantasma',
  lampone: 'trifoglio',
  bosco: 'quadro',
  terracotta: 'tondo',
}

/** Riempie il contenitore, che deve essere posizionato e avere come sfondo il colore del gruppo. */
export function Motif({ color }: { color: GroupColor }) {
  const id = useId()
  const shape = silhouetteOf(SHAPES[color])
  return (
    <svg className={styles.motif} aria-hidden="true">
      <pattern id={id} width="76" height="60" patternUnits="userSpaceOnUse">
        <g transform="translate(4 3) scale(0.26) rotate(-14 50 50)">{shape}</g>
        <g transform="translate(42 33) scale(0.26) rotate(12 50 50)">{shape}</g>
      </pattern>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  )
}
