import { memo, type ReactNode } from 'react'
import { Plane, Vector3 } from 'three'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { LENGTH, SIZES, WIDTH, type Kind } from '../../../../shared/traffic.ts'
import { INK } from './look.ts'

/*
 * I veicoli dell'incrocio, fatti di pochi pezzi. Guardano tutti verso +x, con il centro nell'origine e le ruote a terra:
 * chi li mette sulla strada li gira e li sposta.
 */

/** Oltre le tende non si vede più niente: chi entra e chi esce sparisce lì sotto. */
export const HIDDEN = 0.45
const EDGES = [
  new Plane(new Vector3(1, 0, 0), WIDTH / 2000 + HIDDEN),
  new Plane(new Vector3(-1, 0, 0), WIDTH / 2000 + HIDDEN),
  new Plane(new Vector3(0, 0, 1), LENGTH / 2000 + HIDDEN),
  new Plane(new Vector3(0, 0, -1), LENGTH / 2000 + HIDDEN),
]
export const Coat = ({ color }: { color: string }) => <meshStandardMaterial color={color} flatShading clippingPlanes={EDGES} />

type XYZ = [number, number, number]
const Box = ({ at, size, color, turn }: { at: XYZ; size: XYZ; color: string; turn?: XYZ }) => (
  <mesh position={at} rotation={turn}>
    <boxGeometry args={size} />
    <Coat color={color} />
  </mesh>
)
const Ball = ({ at, r, color }: { at: XYZ; r: number; color: string }) => (
  <mesh position={at}>
    <sphereGeometry args={[r, 12, 9]} />
    <Coat color={color} />
  </mesh>
)
/** Una ruota, o qualunque dischetto in piedi lungo la strada. */
const Wheel = ({ x, z, r = 0.2, wide = 0.16 }: { x: number; z: number; r?: number; wide?: number }) => (
  <mesh position={[x, r, z]} rotation={[Math.PI / 2, 0, 0]}>
    <cylinderGeometry args={[r, r, wide, 12]} />
    <Coat color="#33295c" />
  </mesh>
)
const Wheels = ({ xs, z, r }: { xs: number[]; z: number; r?: number }) =>
  xs.flatMap((x) => [-z, z].map((side) => <Wheel key={`${x}${side}`} x={x} z={side} r={r} />))

/** Un amico della fiera: la testa con gli occhi verso dove si va. */
export function Friend({
  at,
  size = 0.27,
  color,
  shape,
  mask,
}: {
  at: XYZ
  size?: number
  color: string
  shape: AvatarShape
  mask?: boolean
}) {
  // Con la mascherina gli occhi stanno sulla stoffa; la goccia in alto è stretta, e la porta più giù.
  const low = mask && shape === 'goccia'
  const [x, y] = [mask ? 0.98 : 0.86, low ? -0.3 : 0.18]
  const eyes = [-0.36, 0.36].map((z) => <Ball key={z} at={[size * x, size * y, z * size]} r={size * 0.17} color={mask ? '#ffffff' : INK} />)
  return (
    // Il viso un po' all'insù: chi gioca guarda dall'alto.
    <group position={at} rotation={[0, 0, shape === 'goccia' ? 0.3 : 0.65]}>
      <mesh>
        {shape === 'quadro' ? (
          <boxGeometry args={[size * 1.75, size * 1.75, size * 1.75]} />
        ) : shape === 'goccia' ? (
          <coneGeometry args={[size * 1.05, size * 2.2, 14]} />
        ) : shape === 'fantasma' ? (
          <cylinderGeometry args={[size * 0.8, size, size * 1.8, 14]} />
        ) : (
          <sphereGeometry args={[size, 14, 10]} />
        )}
        <Coat color={color} />
      </mesh>
      {shape === 'fantasma' && <Ball at={[0, size * 0.85, 0]} r={size * 0.8} color={color} />}
      {(shape === 'fiore' || shape === 'trifoglio') &&
        [-1, 0, 1].map((i) => (
          <Ball key={i} at={[-size * 0.25, size * (0.55 - Math.abs(i) * 0.2), i * size * 0.7]} r={size * 0.5} color={color} />
        ))}
      {/* La mascherina del Ladro di caramelle. */}
      {mask && (
        <Box
          at={[size * (low ? 0.54 : 0.6), size * y, 0]}
          size={[size * (low ? 0.86 : 0.74), size * 0.5, size * (low ? 1.5 : 1.8)]}
          color={INK}
        />
      )}
      {eyes}
    </group>
  )
}

export type Rider = { color: string; shape: AvatarShape }
type Props = { coat: string; rider: Rider }

const Car = ({ coat, rider }: Props) => (
  <>
    <Box at={[0, 0.36, 0]} size={[1.58, 0.34, 0.86]} color={coat} />
    <Box at={[-0.62, 0.58, 0]} size={[0.32, 0.14, 0.78]} color={coat} />
    <Box at={[0.18, 0.66, 0]} size={[0.07, 0.3, 0.74]} color="#e4f6ff" turn={[0, 0, 0.25]} />
    <Box at={[0.44, 0.545, 0]} size={[0.62, 0.05, 0.22]} color="#ffffff" />
    <Friend at={[-0.16, 0.76, 0]} color={rider.color} shape={rider.shape} />
    {[-0.27, 0.27].map((z) => (
      <Ball key={z} at={[0.78, 0.4, z]} r={0.1} color="#fff4b0" />
    ))}
    <Wheels xs={[-0.48, 0.48]} z={0.4} />
  </>
)

/** L'autoscontro: la gomma tutta intorno e l'asta con la scintilla. */
const Kart = ({ coat, rider }: Props) => (
  <>
    <mesh position={[0, 0.2, 0]} scale={[1.45, 1, 1]}>
      <cylinderGeometry args={[0.42, 0.42, 0.24, 18]} />
      <Coat color="#33295c" />
    </mesh>
    <mesh position={[0, 0.4, 0]} scale={[1.4, 1, 1]}>
      <cylinderGeometry args={[0.33, 0.39, 0.22, 18]} />
      <Coat color={coat} />
    </mesh>
    <Friend at={[0.02, 0.68, 0]} size={0.25} color={rider.color} shape={rider.shape} />
    <mesh position={[-0.44, 0.8, 0]}>
      <cylinderGeometry args={[0.025, 0.025, 0.8, 6]} />
      <Coat color="#fff4e0" />
    </mesh>
    <mesh position={[-0.44, 1.24, 0]}>
      <octahedronGeometry args={[0.13]} />
      <Coat color="#ffd43b" />
    </mesh>
  </>
)

const Bike = ({ coat, rider }: Props) => (
  <>
    {[-0.36, 0.36].map((x) => (
      <mesh key={x} position={[x, 0.25, 0]}>
        <torusGeometry args={[0.2, 0.045, 6, 16]} />
        <Coat color="#33295c" />
      </mesh>
    ))}
    <Box at={[-0.02, 0.42, 0]} size={[0.62, 0.08, 0.08]} color={coat} />
    <Box at={[0.31, 0.5, 0]} size={[0.07, 0.42, 0.07]} color={coat} />
    <Box at={[0.31, 0.72, 0]} size={[0.07, 0.07, 0.44]} color="#33295c" />
    <Box at={[-0.12, 0.6, 0]} size={[0.24, 0.32, 0.26]} color={coat} turn={[0, 0, -0.25]} />
    <Friend at={[-0.02, 0.95, 0]} size={0.24} color={rider.color} shape={rider.shape} />
  </>
)

/** Il furgone dei gelati: le strisce sul tetto e il cono in cima. */
const Van = ({ coat }: Props) => (
  <>
    <Box at={[-0.22, 0.6, 0]} size={[1.62, 0.8, 0.98]} color={coat} />
    <Box at={[0.78, 0.44, 0]} size={[0.5, 0.48, 0.94]} color="#ffa6d5" />
    <Box at={[0.63, 0.8, 0]} size={[0.12, 0.34, 0.86]} color="#74ccff" turn={[0, 0, 0.35]} />
    {[-0.84, -0.42, 0, 0.42].map((x) => (
      <Box key={x} at={[x, 1.02, 0]} size={[0.21, 0.06, 1.02]} color="#ff8fb8" />
    ))}
    <mesh position={[-0.24, 1.22, 0]} rotation={[Math.PI, 0, 0]}>
      <coneGeometry args={[0.16, 0.36, 10]} />
      <Coat color="#f0b05f" />
    </mesh>
    <Ball at={[-0.24, 1.46, 0]} r={0.2} color="#fff4e0" />
    <Wheels xs={[-0.62, 0.62]} z={0.45} r={0.22} />
  </>
)

/** Il trenino: la locomotiva davanti e due vagoni con dentro qualcuno. */
const Train = ({ coat, rider }: Props) => (
  <>
    <group position={[1.42, 0, 0]}>
      <mesh position={[0.14, 0.5, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[0.3, 0.3, 0.96, 14]} />
        <Coat color={coat} />
      </mesh>
      <Box at={[-0.42, 0.62, 0]} size={[0.5, 0.84, 0.82]} color="#3f6fe0" />
      <Box at={[-0.42, 1.08, 0]} size={[0.66, 0.1, 0.94]} color="#ffd43b" />
      <mesh position={[0.38, 0.92, 0]}>
        <cylinderGeometry args={[0.15, 0.09, 0.36, 10]} />
        <Coat color="#33295c" />
      </mesh>
      <Ball at={[0.64, 0.5, 0]} r={0.13} color="#fff4b0" />
      <Wheels xs={[-0.42, 0.1, 0.46]} z={0.36} r={0.18} />
    </group>
    {(['#ffd43b', '#4be0b0'] as const).map((color, i) => (
      <group key={color} position={[-0.12 - i * 1.4, 0, 0]}>
        <Box at={[0, 0.44, 0]} size={[1.18, 0.46, 0.86]} color={color} />
        <Box at={[0.66, 0.28, 0]} size={[0.24, 0.08, 0.1]} color="#33295c" />
        <Friend at={[0.1, 0.84, 0]} color={i ? '#ffa6d5' : rider.color} shape={i ? 'tondo' : rider.shape} />
        <Wheels xs={[-0.34, 0.34]} z={0.36} r={0.17} />
      </group>
    ))}
  </>
)

const Walker = ({ rider }: Props) => (
  <>
    {[-0.1, 0.1].map((z) => (
      <Box key={z} at={[0, 0.07, z]} size={[0.2, 0.14, 0.12]} color={INK} />
    ))}
    <Friend at={[0, 0.42, 0]} size={0.3} color={rider.color} shape={rider.shape} />
  </>
)

const MODELS: Record<Kind, (props: Props) => ReactNode> = {
  auto: Car,
  bici: Bike,
  furgone: Van,
  kart: Kart,
  trenino: Train,
  persona: Walker,
}

/** Un veicolo con la sua ombra a terra. */
export const Vehicle = memo(function Vehicle({ kind, coat, color, shape }: { kind: Kind; coat: string } & Rider) {
  const Model = MODELS[kind]
  const { long, wide } = SIZES[kind]
  return (
    <>
      <mesh position={[0.05, 0.035, 0.08]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[long / 1000 + 0.06, wide / 1000 + 0.1]} />
        <meshBasicMaterial color={INK} transparent opacity={0.28} clippingPlanes={EDGES} />
      </mesh>
      <Model coat={coat} rider={{ color, shape }} />
    </>
  )
})
