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

const Coins = () => (
  <Floating>
    {[3, 5, 2].map((height, column) =>
      Array.from({ length: height }, (_, i) => (
        <mesh key={`${column}-${i}`} position={[(column - 1) * 1.35, -0.6 + i * 0.3, 0]}>
          <cylinderGeometry args={[0.6, 0.6, 0.24, 28]} />
          <Paint color={i % 2 ? '#ffe27a' : '#ffc531'} />
        </mesh>
      )),
    )}
  </Floating>
)

const Letter = () => (
  <Floating>
    <group rotation={[-0.5, 0, 0.12]}>
      <mesh position={[0, 0.4, 0]}><boxGeometry args={[2.6, 1.7, 0.16]} /><Paint color="#fff4e0" /></mesh>
      <mesh position={[0, 0.78, 0.1]} rotation={[0, 0, Math.PI / 4]} scale={[1, 1, 0.08]}>
        <boxGeometry args={[1.3, 1.3, 1]} /><Paint color="#ffd9a8" />
      </mesh>
      <mesh position={[0, 0.35, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.28, 0.28, 0.12, 20]} /><Paint color="#ff5a5f" />
      </mesh>
    </group>
  </Floating>
)

const SCENES: Record<GameId, () => ReactNode> = { traghetto: Ferry, asta: Coins, posta: Letter }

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
