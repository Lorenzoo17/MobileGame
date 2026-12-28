import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useLayoutEffect, useRef, type RefObject } from 'react'
import { BoxGeometry, BufferAttribute, OrthographicCamera, type Group, type Mesh, type MeshBasicMaterial } from 'three'
import { heightOf, SIDE, type Block, type Stack } from '../../../../shared/quick/stack.ts'
import { quickStart, toonOf } from '../scene/Toon.tsx'

/*
 * La torre di blocchi in 3D, vista di tre quarti: è il gioco dove la profondità serve, perché i blocchi arrivano una
 * volta da destra e una volta da sinistra. Un lato intero è lungo 2; ogni blocco è alto TALL.
 */

const UNIT = 2 / SIDE
const TALL = 0.42
/** Quanta torre si disegna sotto la cima: il resto è fuori dallo schermo. */
const SEEN = 16
/** Quanto mondo sta nella larghezza dello schermo. */
const WIDE = 6

/** Un cubo bianco da un'unità: il colore lo dà la tinta. */
const cube = new BoxGeometry(1, 1, 1)
cube.setAttribute(
  'color',
  new BufferAttribute(
    new Float32Array(cube.attributes.position!.count * 4).map((_, i) => (i % 4 === 3 ? 0 : 1)),
    4,
  ),
)

export const colorOf = (hue: number, n: number) => `hsl(${(hue + n * 12) % 360}, 78%, ${n % 2 ? 66 : 62}%)`

const Box = ({ block, y, color, tall = TALL }: { block: Block; y: number; color: string; tall?: number }) => (
  <mesh
    geometry={cube}
    material={toonOf(color)}
    position={[block.x * UNIT, y - tall / 2, block.z * UNIT]}
    scale={[Math.max(0.01, block.w * UNIT), tall, Math.max(0.01, block.d * UNIT)]}
    dispose={null}
  />
)

/** Dove sta il blocco che scorre: lo dice la partita a ogni fotogramma; null quando non c'è. */
export type Film = { moving: Block | null }

/** La camera sale piano con la torre. */
function Rise({ level }: { level: number }) {
  const camera = useThree((s) => s.camera)
  const { width, height } = useThree((s) => s.size)
  const at = useRef(level)
  useLayoutEffect(() => {
    if (!(camera instanceof OrthographicCamera)) return
    // Sui telefoni bassi si allarga un po', così sotto il blocco si vede sempre la torre.
    camera.zoom = Math.min(width / WIDE, height / 8.4)
    camera.updateProjectionMatrix()
  }, [camera, width, height])
  useFrame((_, gap) => {
    at.current += (level - at.current) * Math.min(1, gap * 7)
    const y = at.current * TALL - 0.9
    camera.position.set(20, y + 17, 20)
    camera.lookAt(0, y, 0)
  })
  return null
}

function Moving({ film, n, hue }: { film: RefObject<Film>; n: number; hue: number }) {
  const ref = useRef<Mesh>(null)
  useFrame(() => {
    const mesh = ref.current
    const block = film.current.moving
    if (!mesh) return
    mesh.visible = !!block
    if (!block) return
    mesh.position.set(block.x * UNIT, n * TALL + TALL / 2, block.z * UNIT)
    mesh.scale.set(block.w * UNIT, TALL, block.d * UNIT)
  })
  return <mesh ref={ref} geometry={cube} material={toonOf(colorOf(hue, n + 1))} visible={false} dispose={null} />
}

/** Il pezzo tagliato cade girando dalla parte dove sporgeva. */
function Scrap({ scrap, hue }: { scrap: NonNullable<Stack['scrap']>; hue: number }) {
  const ref = useRef<Group>(null)
  const t = useRef(0)
  useFrame((_, gap) => {
    if (!ref.current) return
    t.current += Math.min(gap, 0.05)
    const s = t.current
    ref.current.position.set(scrap.x * UNIT, scrap.n * TALL - TALL / 2 - 9 * s * s, scrap.z * UNIT)
    ref.current.position[scrap.axis] += scrap.side * s * 1.1
    ref.current.rotation[scrap.axis === 'x' ? 'z' : 'x'] = (scrap.axis === 'x' ? -1 : 1) * scrap.side * s * 3
    ref.current.visible = s < 1.4
  })
  return (
    <group ref={ref} position={[0, -99, 0]}>
      <mesh
        geometry={cube}
        material={toonOf(colorOf(hue, scrap.n))}
        scale={[Math.max(0.01, scrap.w * UNIT), TALL, Math.max(0.01, scrap.d * UNIT)]}
        dispose={null}
      />
    </group>
  )
}

/** Il lampo bianco di un centro perfetto. */
function Flash({ block, n }: { block: Block; n: number }) {
  const ref = useRef<Mesh>(null)
  const t = useRef(0)
  useFrame((_, gap) => {
    if (!ref.current) return
    t.current += gap * 2.6
    const more = 0.12 + t.current * 0.45
    ref.current.scale.set(block.w * UNIT + more, 0.03, block.d * UNIT + more)
    ;(ref.current.material as MeshBasicMaterial).opacity = Math.max(0, 0.85 - t.current)
  })
  return (
    <mesh ref={ref} position={[block.x * UNIT, n * TALL - TALL, block.z * UNIT]}>
      <boxGeometry />
      <meshBasicMaterial color="#ffffff" transparent depthWrite={false} />
    </mesh>
  )
}

export function TowerView({ stack, hue, film }: { stack: Stack; hue: number; film: RefObject<Film> }) {
  const { blocks, scrap, neat } = stack
  const n = heightOf(stack)
  const first = Math.max(1, blocks.length - SEEN)
  return (
    <Canvas flat orthographic dpr={[1, 2]} onCreated={quickStart} camera={{ position: [20, 17, 20], near: 0.1, far: 90 }}>
      <Rise level={n} />
      <Box block={blocks[0]!} y={0} color={colorOf(hue, 0)} tall={9} />
      {blocks.slice(first).map((block, i) => (
        <Box key={first + i} block={block} y={(first + i) * TALL} color={colorOf(hue, first + i)} />
      ))}
      {!stack.over && <Moving film={film} n={n} hue={hue} />}
      {scrap && <Scrap key={`pezzo-${scrap.n}`} scrap={scrap} hue={hue} />}
      {neat && n > 0 && <Flash key={`centro-${n}`} block={blocks.at(-1)!} n={n} />}
    </Canvas>
  )
}
