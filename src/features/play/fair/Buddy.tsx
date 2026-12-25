import { memo } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { faceOf, silhouetteOf } from '../../../components/Avatar.tsx'

const INK = '#1d1445'

type Props = {
  color: string
  shape: AvatarShape
  /** Quanto è largo, in unità del disegno che lo ospita. */
  size: number
  /** Il bordo scuro, nelle stesse unità. */
  edge?: number
}

/** Un personaggio dentro a un disegno: la sua sagoma con il bordo scuro, e la sua faccia. Il centro sta in (0, 0). */
export const Buddy = memo(function Buddy({ color, shape, size, edge = 0.9 }: Props) {
  return (
    <g transform={`scale(${size / 100}) translate(-50 -50)`}>
      <g fill={INK} stroke={INK} strokeWidth={(edge * 200) / size} strokeLinejoin="round">
        {silhouetteOf(shape)}
      </g>
      <g fill={color}>{silhouetteOf(shape)}</g>
      {faceOf(shape)}
    </g>
  )
})
