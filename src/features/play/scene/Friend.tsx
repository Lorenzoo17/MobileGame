import type { Plane } from 'three'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { Model } from './models.tsx'

type Props = {
  at?: [number, number, number]
  /** Metà della sua larghezza. */
  size?: number
  color: string
  shape: AvatarShape
  /** Con la mascherina del Ladro di caramelle. */
  mask?: boolean
  /** Di quanto alza il viso: chi gioca guarda dall'alto. */
  up?: number
  clip?: Plane[]
}

/** Un amico della fiera: la stessa sagoma e la stessa faccia del suo avatar, girato verso +x. */
export const Friend = ({ at, size = 0.27, color, shape, mask, up = 0.6, clip }: Props) => (
  <group position={at} rotation={[0, 0, up]} scale={size}>
    <Model pack={mask ? `mask-${shape}` : 'friends'} name={shape} tint={color} clip={clip} />
  </group>
)
