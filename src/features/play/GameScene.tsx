import { Canvas, useFrame } from '@react-three/fiber'
import { useRef, type ReactNode } from 'react'
import type { Group } from 'three'
import type { GameId } from '../../../shared/games.ts'
import { Boat } from './scene/Boat.tsx'
import { Paint } from './scene/Paint.tsx'

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Galleggia e si gira per farsi vedere da più lati; fermo per chi preferisce meno animazioni. */
function Floating({ children }: { children: ReactNode }) {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current || reducedMotion) return
    const t = clock.elapsedTime
    ref.current.position.y = Math.sin(t * 2) * 0.12
    ref.current.rotation.set(0, -0.6 + Math.sin(t * 0.8) * 0.7, Math.sin(t * 2 + 0.8) * 0.09)
  })
  return (
    <group ref={ref} rotation={[0, -0.6, 0]}>
      {children}
    </group>
  )
}

const Ferry = () => (
  <>
    <Floating>
      <Boat />
    </Floating>
    <mesh position={[0, -0.4, 0]}><cylinderGeometry args={[2.1, 1.9, 0.5, 40]} /><Paint color="#35b8f2" /></mesh>
  </>
)

/** Una torta alla fragola sul suo piatto, vista un po' dall'alto. */
const Cake = () => (
  <Floating>
    <group rotation={[0.45, 0, 0]}>
      <mesh position={[0, -0.55, 0]}><cylinderGeometry args={[1.95, 1.95, 0.12, 40]} /><Paint color="#ffffff" /></mesh>
      <mesh position={[0, -0.15, 0]}><cylinderGeometry args={[1.5, 1.5, 0.7, 40]} /><Paint color="#f2bd6d" /></mesh>
      <mesh position={[0, 0.24, 0]}><cylinderGeometry args={[1.42, 1.5, 0.14, 40]} /><Paint color="#ffb3d4" /></mesh>
      {[0, 1, 2, 3, 4].map((i) => (
        <mesh key={i} position={[Math.cos((i * 2 * Math.PI) / 5) * 0.95, 0.42, Math.sin((i * 2 * Math.PI) / 5) * 0.95]}>
          <sphereGeometry args={[0.2, 10, 8]} />
          <Paint color="#e5484d" />
        </mesh>
      ))}
      <mesh position={[0, 0.48, 0]} rotation={[0, 0.4, 0]}><octahedronGeometry args={[0.32]} /><Paint color="#ffd43b" /></mesh>
    </group>
  </Floating>
)

/** I colori delle facce sull'insegna, come nel gioco. */
const FACE_COLORS = ['#ffd43b', '#ff8270', '#ffa6d5', '#74ccff', '#c6ee52', '#ffa63d']
const LIT = 1

/** Il tendone di notte: tetto a spicchi, l'insegna con sei facce e una sola accesa. */
const Lights = () => (
  <Floating>
    <group position={[0, -0.25, 0]}>
      {Array.from({ length: 8 }, (_, i) => (
        <mesh key={i} position={[0, 1.3, 0]}>
          <coneGeometry args={[1.75, 0.9, 3, 1, false, (i * Math.PI) / 4, Math.PI / 4]} />
          <Paint color={i % 2 ? '#ffffff' : '#e5484d'} />
        </mesh>
      ))}
      <mesh position={[0, 1.95, 0]}><sphereGeometry args={[0.12, 10, 8]} /><Paint color="#ffd43b" /></mesh>
      <mesh><boxGeometry args={[2.7, 1.7, 1.5]} /><Paint color="#2b1f66" /></mesh>
      {FACE_COLORS.map((color, i) => (
        <mesh key={color} position={[(i % 3) * 0.82 - 0.82, i < 3 ? 0.36 : -0.38, 0.76]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.3, 0.3, 0.1, 24]} />
          <meshStandardMaterial
            color={color}
            flatShading
            emissive={i === LIT ? color : '#000000'}
            emissiveIntensity={i === LIT ? 0.9 : 0}
            transparent
            opacity={i === LIT ? 1 : 0.55}
          />
        </mesh>
      ))}
      {Array.from({ length: 7 }, (_, i) => (
        <mesh key={i} position={[i * 0.42 - 1.26, 0.9, 0.76]}>
          <sphereGeometry args={[0.07, 8, 6]} />
          <meshStandardMaterial color="#fff4b0" emissive="#ffd43b" emissiveIntensity={0.8} />
        </mesh>
      ))}
    </group>
  </Floating>
)

const SCENES: Record<GameId, () => ReactNode> = { traghetto: Ferry, fetta: Cake, luci: Lights }

/** Un gioco senza scena sua (uno nuovo, che l'app non conosce ancora) usa quella del Traghetto. */
const isKnown = (id: string): id is GameId => Object.hasOwn(SCENES, id)

export default function GameScene({ game }: { game: string }) {
  const Scene = isKnown(game) ? SCENES[game] : Ferry
  return (
    <Canvas flat dpr={[1, 2]} frameloop={reducedMotion ? 'demand' : 'always'} camera={{ position: [0, 2.8, 6.4], fov: 37 }}>
      <ambientLight intensity={1.5} />
      <directionalLight position={[4, 6, 5]} intensity={2.4} />
      <Scene />
    </Canvas>
  )
}
