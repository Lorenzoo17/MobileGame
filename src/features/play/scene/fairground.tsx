import { Paint } from './Paint.tsx'

/* Le cose della fiera che fanno da contorno a più di un gioco in 3D. */

const INK = '#1d1445'

export const Tree = ({ x, z, s = 1 }: { x: number; z: number; s?: number }) => (
  <group position={[x, 0, z]} scale={s}>
    <mesh position={[0, 0.2, 0]}>
      <cylinderGeometry args={[0.09, 0.12, 0.4, 7]} />
      <Paint color="#a5683a" />
    </mesh>
    <mesh position={[0, 0.66, 0]}>
      <icosahedronGeometry args={[0.44]} />
      <Paint color="#4fb56b" />
    </mesh>
  </group>
)

/** Un chioschetto con il tettuccio a punta. */
export const Kiosk = ({ x, z, color }: { x: number; z: number; color: string }) => (
  <group position={[x, 0, z]}>
    <mesh position={[0, 0.36, 0]}>
      <boxGeometry args={[1, 0.72, 0.8]} />
      <Paint color="#fff4e0" />
    </mesh>
    <mesh position={[0, 0.42, 0.42]}>
      <boxGeometry args={[0.72, 0.3, 0.06]} />
      <Paint color={INK} />
    </mesh>
    <mesh position={[0, 0.98, 0]} rotation={[0, Math.PI / 4, 0]}>
      <coneGeometry args={[0.86, 0.56, 4]} />
      <Paint color={color} />
    </mesh>
    <mesh position={[0, 1.3, 0]}>
      <sphereGeometry args={[0.09, 8, 6]} />
      <Paint color="#ffd43b" />
    </mesh>
  </group>
)
