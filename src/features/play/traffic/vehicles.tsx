import { memo } from 'react'
import { Plane, Vector3 } from 'three'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { LENGTH, SIZES, WIDTH, type Kind } from '../../../../shared/traffic.ts'
import { Friend } from '../scene/Friend.tsx'
import { Model } from '../scene/models.tsx'
import { Shadow } from '../scene/Shadow.tsx'

/*
 * I veicoli dell'incrocio (tools/models/traffic.py) con chi li guida. Guardano tutti verso +x, con il centro nell'origine
 * e le ruote a terra: chi li mette sulla strada li gira e li sposta.
 */

/** Oltre le tende non si vede più niente: chi entra e chi esce sparisce lì sotto. */
export const HIDDEN = 0.45
const EDGES = [
  new Plane(new Vector3(1, 0, 0), WIDTH / 2000 + HIDDEN),
  new Plane(new Vector3(-1, 0, 0), WIDTH / 2000 + HIDDEN),
  new Plane(new Vector3(0, 0, 1), LENGTH / 2000 + HIDDEN),
  new Plane(new Vector3(0, 0, -1), LENGTH / 2000 + HIDDEN),
]

/** Dove sta seduto chi guida, e quanto è grande. Il furgone ha il suo gelataio, che non si vede. */
const SEATS: Partial<Record<Kind, { at: [number, number, number]; size: number }>> = {
  auto: { at: [-0.14, 0.77, 0], size: 0.28 },
  kart: { at: [0, 0.66, 0], size: 0.26 },
  bici: { at: [-0.1, 1.02, 0], size: 0.24 },
  trenino: { at: [-0.12, 0.84, 0], size: 0.29 },
  persona: { at: [0, 0.38, 0], size: 0.3 },
}

export type Rider = { color: string; shape: AvatarShape }

/** Un veicolo con chi lo guida e la sua ombra a terra. */
export const Vehicle = memo(function Vehicle({ kind, coat, color, shape }: { kind: Kind; coat: string } & Rider) {
  const { long, wide } = SIZES[kind]
  const seat = SEATS[kind]
  return (
    <>
      <group position={[0.06, 0.03, 0.04]}>
        <Shadow w={long / 1000 + 0.28} d={wide / 1000 + 0.3} clip={EDGES} />
      </group>
      {kind === 'persona' ? (
        <Model pack="friends" name="feet" clip={EDGES} />
      ) : (
        <Model pack="traffic" name={kind} tint={coat} clip={EDGES} />
      )}
      {seat && <Friend {...seat} color={color} shape={shape} clip={EDGES} />}
      {kind === 'trenino' && <Friend at={[-1.52, 0.84, 0]} size={0.29} color="#ffa6d5" shape="tondo" clip={EDGES} />}
    </>
  )
})
