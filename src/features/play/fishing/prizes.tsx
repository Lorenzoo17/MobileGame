import { ExtrudeGeometry, Shape } from 'three'
import type { ReactNode } from 'react'
import type { Prize } from '../../../../shared/fishing.ts'
import { Paint } from '../scene/Paint.tsx'
import { INK } from './look.ts'

/*
 * I premi della vasca, fatti di pochi pezzi. Guardano verso +x, con il centro nell'origine e l'acqua a y = 0.
 * Stanno tutti dentro il loro raggio (PRIZE_INFO): quello che si vede è quello che il magnete prende.
 */

type XYZ = [number, number, number]
const Ball = ({ at, r, color, scale }: { at: XYZ; r: number; color: string; scale?: XYZ }) => (
  <mesh position={at} scale={scale}>
    <sphereGeometry args={[r, 14, 10]} />
    <Paint color={color} />
  </mesh>
)
const Eyes = ({ x, y, z, r = 0.035 }: { x: number; y: number; z: number; r?: number }) =>
  [-z, z].map((side) => <Ball key={side} at={[x, y, side]} r={r} color={INK} />)

/** La corona sta sdraiata un po' all'indietro, con il davanti verso chi guarda. */
const Crown = () => (
  <group position={[0, 0.06, 0.05]} rotation={[-0.75, 0, 0]}>
    <mesh position={[0, 0.06, 0]}>
      <cylinderGeometry args={[0.21, 0.2, 0.16, 15]} />
      <Paint color="#ffb800" />
    </mesh>
    {[0, 1, 2, 3, 4].map((i) => {
      const a = (i * 2 * Math.PI) / 5 + Math.PI / 2
      return (
        <group key={i} position={[Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15]}>
          <mesh position={[0, 0.25, 0]}>
            <coneGeometry args={[0.075, 0.22, 6]} />
            <Paint color="#ffc933" />
          </mesh>
          <Ball at={[0, 0.37, 0]} r={0.035} color="#ffffff" />
        </group>
      )
    })}
    {[-0.6, 0, 0.6].map((turn) => (
      <Ball key={turn} at={[Math.sin(turn) * 0.205, 0.06, Math.cos(turn) * 0.205]} r={0.038} color="#ff2f7e" />
    ))}
  </group>
)

const star = new Shape()
for (let i = 0; i < 10; i++) {
  const r = i % 2 ? 0.145 : 0.29
  const a = (i * Math.PI) / 5
  if (i) star.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  else star.moveTo(r, 0)
}
star.closePath()
const starBlock = new ExtrudeGeometry(star, { depth: 0.12, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 1 })
/** La stella marina, sdraiata sull'acqua. */
const Star = () => (
  <group position={[0, 0.06, 0]}>
    <mesh rotation={[-Math.PI / 2, 0, 0]} geometry={starBlock}>
      <Paint color="#ff7eb8" />
    </mesh>
    <Eyes x={0.05} y={0.15} z={0.06} r={0.03} />
  </group>
)

const Fish = () => (
  <>
    <Ball at={[0.05, 0.12, 0]} r={0.2} scale={[1.45, 0.95, 0.9]} color="#ff8a3d" />
    <mesh position={[-0.28, 0.14, 0]} rotation={[0, 0, -Math.PI / 2]} scale={[1, 1, 0.45]}>
      <coneGeometry args={[0.17, 0.16, 8]} />
      <Paint color="#ffd43b" />
    </mesh>
    <mesh position={[0.02, 0.32, 0]} rotation={[0, 0, 0.35]} scale={[1, 1, 0.3]}>
      <coneGeometry args={[0.12, 0.16, 6]} />
      <Paint color="#ffd43b" />
    </mesh>
    <Eyes x={0.23} y={0.19} z={0.1} />
  </>
)

const Duck = () => (
  <>
    <Ball at={[-0.06, 0.12, 0]} r={0.26} scale={[1.28, 0.8, 1]} color="#ffdf3d" />
    <mesh position={[-0.33, 0.24, 0]} rotation={[0, 0, 0.9]}>
      <coneGeometry args={[0.1, 0.2, 8]} />
      <Paint color="#ffdf3d" />
    </mesh>
    <Ball at={[0.14, 0.38, 0]} r={0.17} color="#ffe566" />
    <mesh position={[0.33, 0.36, 0]} scale={[1, 0.5, 1]}>
      <sphereGeometry args={[0.085, 10, 8]} />
      <Paint color="#ff8a3d" />
    </mesh>
    <Eyes x={0.27} y={0.44} z={0.08} r={0.032} />
  </>
)

/** Uno stivale vecchio, sdraiato. */
const Boot = () => (
  <>
    <mesh position={[-0.12, 0.1, 0]} rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[0.15, 0.17, 0.46, 12]} />
      <Paint color="#7a5a86" />
    </mesh>
    <mesh position={[-0.35, 0.1, 0]} rotation={[0, 0, Math.PI / 2]}>
      <cylinderGeometry args={[0.185, 0.185, 0.07, 12]} />
      <Paint color="#a98bb5" />
    </mesh>
    <mesh position={[0.2, 0.1, 0.09]}>
      <boxGeometry args={[0.22, 0.26, 0.46]} />
      <Paint color="#7a5a86" />
    </mesh>
    <mesh position={[0.34, 0.1, 0.07]}>
      <boxGeometry args={[0.06, 0.28, 0.42]} />
      <Paint color="#33295c" />
    </mesh>
  </>
)

/** Una lattina aperta, con il coperchio alzato. */
const Tin = () => (
  <group position={[0, 0.02, 0]}>
    <mesh position={[0, 0.12, 0]}>
      <cylinderGeometry args={[0.24, 0.24, 0.3, 14]} />
      <Paint color="#8d97ad" />
    </mesh>
    <mesh position={[0, 0.12, 0]}>
      <cylinderGeometry args={[0.247, 0.247, 0.15, 14]} />
      <Paint color="#5f9e6e" />
    </mesh>
    <mesh position={[0, 0.275, 0]}>
      <cylinderGeometry args={[0.2, 0.2, 0.012, 14]} />
      <Paint color="#33295c" />
    </mesh>
    <mesh position={[-0.27, 0.41, 0]} rotation={[0, 0, 1.25]}>
      <cylinderGeometry args={[0.18, 0.18, 0.025, 12]} />
      <Paint color="#c4ccdb" />
    </mesh>
  </group>
)

export const MODELS: Record<Prize, () => ReactNode> = {
  corona: Crown,
  stella: Star,
  pesce: Fish,
  papera: Duck,
  stivale: Boot,
  lattina: Tin,
}

/** Quanto è alto ogni premio: le punte del magnete lo tengono dalla cima, senza entrarci. */
export const TOPS: Record<Prize, number> = { corona: 0.42, stella: 0.26, pesce: 0.42, papera: 0.57, stivale: 0.31, lattina: 0.6 }

/** Il magnete a ferro di cavallo, con le punte in basso all'altezza y = 0. */
export const Magnet = () => (
  <>
    <mesh position={[0, 0.42, 0]}>
      <torusGeometry args={[0.24, 0.1, 8, 16, Math.PI]} />
      <Paint color="#e5344d" />
    </mesh>
    {[-0.24, 0.24].map((x) => (
      <group key={x} position={[x, 0, 0]}>
        <mesh position={[0, 0.3, 0]}>
          <cylinderGeometry args={[0.1, 0.1, 0.24, 10]} />
          <Paint color="#e5344d" />
        </mesh>
        <mesh position={[0, 0.09, 0]}>
          <cylinderGeometry args={[0.1, 0.1, 0.18, 10]} />
          <Paint color="#eef2f8" />
        </mesh>
      </group>
    ))}
  </>
)
