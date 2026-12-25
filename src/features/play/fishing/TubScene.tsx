import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { memo, useLayoutEffect, useRef, type RefObject } from 'react'
import { DoubleSide, Shape, Vector3, type Group, type Mesh, type MeshBasicMaterial } from 'three'
import {
  BUSY_MS,
  currentAt,
  diveOf,
  DROP_MS,
  FLIP_MS,
  MAGNET,
  placeOf,
  PRIZE_INFO,
  RINGS,
  TUB,
  type Caught,
  type Current,
  type Floater,
  type FishingData,
  type Haul,
} from '../../../../shared/fishing.ts'
import { Frame } from '../scene/Frame.tsx'
import { Model, Models, preload, type Spot } from '../scene/models.tsx'
import { quickStart } from '../scene/Toon.tsx'
import { Shadows } from '../scene/Shadow.tsx'
import { Pool } from '../scene/Water.tsx'
import { Magnet, PrizeModel, TOPS } from './prizes.tsx'

preload('duck', 'fair', 'fishing')

/*
 * La vasca in 3D, vista un po' dall'alto. Un quadretto è un'unità; l'acqua sta a y = 0 e chi guarda verso +z.
 * Tutto quello che si muove legge da `live` a ogni fotogramma: la pagina si ridisegna solo quando si lancia.
 */

export type Live = {
  /** Millisecondi dall'inizio. */
  t: number
  /** Dove sta il magnete, in quadretti. */
  x: number
  holding: boolean
  hauls: Haul[]
}
/** Da un punto della scena a uno della tela, in punti. */
export type Project = (x: number, y: number, z: number) => [left: number, top: number]

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const TILT = (54 * Math.PI) / 180
const BEAM = 4.5
const POST = 4
const HOVER = 2.3
/** Quanto stanno in alto le punte quando il magnete è giù. */
const CONTACT = 0.62
const CORNERS: [number, number, number][] = [-1, 1].flatMap((side): [number, number, number][] => [
  [side * (POST + 0.2), BEAM + 0.2, 0],
  [side * (POST + 0.2), -0.9, 0],
  [side * 2.6, -0.9, 3.4],
])

/** A che punto è il lancio in corso: ms dal rilascio, o null se il magnete è pronto. */
function casting({ hauls, t }: Live) {
  const last = hauls.at(-1)
  return last && t < last.at + BUSY_MS ? { haul: last, ms: Math.max(0, t - last.at) } : null
}
/** Quanto è alto il magnete durante un lancio: scende accelerando, risale piano. */
function heightOf(ms: number) {
  if (ms < DROP_MS) return HOVER + (CONTACT - HOVER) * (ms / DROP_MS) ** 2
  const up = Math.min(1, Math.max(0, (ms - DROP_MS - 60) / 560))
  return CONTACT + (HOVER - CONTACT) * (1 - (1 - up) ** 2)
}

function Sight({ project }: { project: RefObject<Project | null> }) {
  const camera = useThree((s) => s.camera)
  const { width, height } = useThree((s) => s.size)
  useLayoutEffect(() => {
    project.current = (x, y, z) => {
      const p = new Vector3(x, y, z).project(camera)
      return [((p.x + 1) / 2) * width, ((1 - p.y) / 2) * height]
    }
  }, [camera, width, height, project])
  return null
}

// ---------------------------------------------------------------- La vasca

const LAWN = -1.02
const TREES: Spot[] = [
  { x: -4.6, z: -6.2, s: 1.2 },
  { x: 4.7, z: -6, s: 1.1, turn: 1 },
  { x: -3.6, z: -10.4, s: 1.2, turn: 2 },
  { x: 3.9, z: -10.8, s: 1.3, turn: 3 },
  { x: -3.9, z: 5.9, s: 1.2, turn: 4 },
  { x: 3.7, z: 6.4, s: 1.1, turn: 5 },
  { x: 0.4, z: 7.6, turn: 1.5 },
  { x: -2.4, z: 8.8, s: 1.2, turn: 2.5 },
  { x: 3, z: 9.6, s: 1.2, turn: 3.5 },
]
const KIOSKS = [
  { x: -2.6, z: -7.4, color: '#ffa63d' },
  { x: 2.7, z: -7.7, color: '#ffa6d5' },
  { x: 0, z: -8.6, color: '#74ccff' },
]
const TUFTS: Spot[] = [[-4.4, 4.6], [4.6, 4.4], [-1.6, 6.3], [2, 6.1], [-3.4, 7.8], [1.6, 8.7], [-4.6, -4.4], [4.4, -4.2], [-1.2, -6], [1.4, -6.3], [-4.2, -8.6], [4.3, -8.4]].map(([x, z], i) => ({ x: x!, z: z!, turn: i * 1.3 })) // prettier-ignore
const FLOWERS = ['#ffffff', '#ffa6d5', '#ffd43b'].map((color, k) => ({
  color,
  spots: [[-3.1, 6.6], [2.7, 7.6], [-0.9, 7], [4.4, 5.4], [-4.7, 7.3], [1.1, 6.4], [-3.9, -5.2], [3.6, -5.3], [0.4, -6.4]] // prettier-ignore
    .filter((_, i) => i % 3 === k)
    .map(([x, z]) => ({ x: x!, z: z!, s: 1.5 })),
}))
const SHADES = [...TREES.map(({ x, z, s = 1 }) => ({ x, z, w: 1.25 * s })), ...KIOSKS.map(({ x, z }) => ({ x, z, w: 1.6 }))]

const Tub = memo(function Tub() {
  return (
    <>
      <mesh position={[0, LAWN, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[60, 60]} />
        <meshBasicMaterial color="#a5dc84" />
      </mesh>
      <Shadows spots={SHADES} y={LAWN + 0.01} />
      <group position={[0, LAWN, 0]}>
        <Models pack="fair" name="tree" spots={TREES} />
        <Models pack="fair" name="tuft" spots={TUFTS} />
        {FLOWERS.map(({ color, spots }) => (
          <Models key={color} pack="fair" name="flower" tint={color} spots={spots} />
        ))}
        {KIOSKS.map(({ x, z, color }) => (
          <group key={x} position={[x, 0, z]}>
            <Model pack="fair" name="kiosk" tint={color} />
          </group>
        ))}
      </group>
      <Model pack="fishing" name="tub" />
      <Pool radius={TUB + 0.06} />
      {/* Dove può scendere il magnete. */}
      {Array.from({ length: 15 }, (_, i) => (i - 7) * 0.44).map((x) => (
        <mesh key={x} position={[x, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.24, 0.06]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.6} depthWrite={false} />
        </mesh>
      ))}
      <Model pack="fishing" name="bridge" />
    </>
  )
})

// ---------------------------------------------------------------- Le correnti

/** Quanto prima di cambiare verso una corrente si accende. */
const WARNING_MS = 1_100
const ARROW = new Shape()
ARROW.moveTo(-0.1, -0.17)
ARROW.lineTo(0.02, -0.17)
ARROW.lineTo(0.14, 0)
ARROW.lineTo(0.02, 0.17)
ARROW.lineTo(-0.1, 0.17)
ARROW.lineTo(0.02, 0)
ARROW.closePath()

/** Una corrente: una corsia più chiara, con le frecce che girano insieme ai premi e dicono da che parte va. */
function Stream({ ring, current, live }: { ring: number; current: Current; live: RefObject<Live> }) {
  const { radius, seats } = RINGS[ring]!
  const spinner = useRef<Group>(null)
  const lane = useRef<MeshBasicMaterial>(null)
  const arrows = useRef<(Mesh | null)[]>([])
  useFrame(() => {
    const { t } = live.current
    const { turned, dir } = currentAt(current, t)
    if (spinner.current) spinner.current.rotation.y = -turned
    for (const arrow of arrows.current) arrow?.scale.set(dir, 1, 1)
    // Sta per cambiare: la corsia si accende.
    const turning = current.flips.some((f) => t > f - WARNING_MS && t < f + FLIP_MS)
    if (!lane.current) return
    lane.current.color.set(turning ? '#b79bff' : '#ffffff')
    lane.current.opacity = turning ? 0.82 + (reducedMotion ? 0 : 0.16 * Math.sin(t / 70)) : 0.16
  })
  return (
    <>
      <mesh position={[0, 0.012, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[radius - 0.36, radius + 0.36, 48]} />
        <meshBasicMaterial ref={lane} color="#ffffff" transparent opacity={0.16} depthWrite={false} />
      </mesh>
      <group ref={spinner}>
        {Array.from({ length: Math.round(seats * 0.75) + 1 }, (_, i, all = Math.round(seats * 0.75) + 1) => (
          <group key={i} rotation={[0, (-i * 2 * Math.PI) / all, 0]}>
            <group position={[radius, 0.016, 0]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
              <mesh
                ref={(mesh) => {
                  arrows.current[i] = mesh
                }}
              >
                <shapeGeometry args={[ARROW]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.75} depthWrite={false} side={DoubleSide} />
              </mesh>
            </group>
          </group>
        ))}
      </group>
    </>
  )
}

// ---------------------------------------------------------------- I premi

/** I cerchi sull'acqua sopra a chi si è tuffato: si può seguire dov'è. */
function Bubbles({ data, floater, n, live }: { data: FishingData; floater: Floater; n: number; live: RefObject<Live> }) {
  const ref = useRef<Group>(null)
  const ring = useRef<Mesh>(null)
  useFrame(() => {
    const { hauls, t } = live.current
    const under = diveOf(floater, t)
    const landed = hauls.find((h) => h.caught.some((c) => c.n === n))
    if (!ref.current || !ring.current) return
    ref.current.visible = under > 0 && !(landed && t >= landed.at + DROP_MS)
    if (!ref.current.visible) return
    const { x, y } = placeOf(data, floater, t)
    ref.current.position.set(x, 0.022, y)
    const wave = reducedMotion ? 0.5 : (t % 700) / 700
    ring.current.scale.setScalar(0.5 + wave * 0.9)
    ;(ring.current.material as MeshBasicMaterial).opacity = 0.9 * (1 - wave)
  })
  return (
    <group ref={ref} visible={false} rotation={[-Math.PI / 2, 0, 0]}>
      <mesh>
        <circleGeometry args={[0.24, 20]} />
        <meshBasicMaterial color="#1c7fbd" transparent opacity={0.55} depthWrite={false} />
      </mesh>
      <mesh ref={ring}>
        <ringGeometry args={[0.24, 0.3, 24]} />
        <meshBasicMaterial color="#ffffff" transparent depthWrite={false} />
      </mesh>
    </group>
  )
}

function Floating({ data, n, floater, live }: { data: FishingData; n: number; floater: Floater; live: RefObject<Live> }) {
  const ref = useRef<Group>(null)
  const ripple = useRef<Mesh>(null)
  useFrame(() => {
    const group = ref.current
    if (!group || !ripple.current) return
    const { hauls, t } = live.current
    const haul = hauls.find((h) => h.caught.some((c: Caught) => c.n === n))
    const landed = haul && haul.at + DROP_MS
    const place = placeOf(data, floater, landed === undefined ? t : Math.min(t, landed))
    // La corona non si gira: vista di spalle non si riconoscerebbe.
    group.rotation.y = floater.kind === 'corona' ? 0 : -place.heading
    group.scale.setScalar(1)
    if (!haul || landed === undefined || t < landed) {
      const under = diveOf(floater, t)
      group.visible = under < 1
      // L'anello d'acqua che si muove intorno a chi galleggia.
      ripple.current.visible = under < 0.3
      ripple.current.position.set(place.x, 0.018, place.y)
      ripple.current.scale.setScalar(PRIZE_INFO[floater.kind].r * (1.02 + (reducedMotion ? 0 : 0.07 * Math.sin(t / 420 + n * 1.7))))
      group.position.set(place.x, (reducedMotion ? 0 : Math.sin(t / 420 + n * 1.7) * 0.03) - under * (TOPS[floater.kind] + 0.1), place.y)
      return
    }
    // Attaccato: si raccoglie sotto le punte e sale con il magnete, poi si mette via. In due restano dove sono, o si toccherebbero.
    ripple.current.visible = false
    const ms = t - haul.at
    const near = Math.min(1, (t - landed) / 200)
    const x = haul.x / 1000
    const pull = haul.caught.length > 1 ? 1 : 0.25
    group.position.set(
      x + (place.x - x) * (1 - near * (1 - pull)),
      near * (heightOf(ms) - TOPS[floater.kind]),
      place.y * (1 - near * (1 - pull)),
    )
    const away = Math.max(0, Math.min(1, (ms - (BUSY_MS - 260)) / 240))
    group.scale.setScalar(Math.max(0.001, 1 - away))
    group.visible = away < 1
  })
  return (
    <>
      <mesh ref={ripple} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.8, 1, 28]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.45} depthWrite={false} />
      </mesh>
      <group ref={ref}>
        <PrizeModel kind={floater.kind} />
      </group>
    </>
  )
}

// ---------------------------------------------------------------- Il magnete

function Crane({ live }: { live: RefObject<Live> }) {
  const hook = useRef<Group>(null)
  const magnet = useRef<Group>(null)
  const rope = useRef<Mesh>(null)
  const mark = useRef<Group>(null)
  const wave = useRef<Mesh>(null)
  const swing = useRef<Group>(null)
  const old = useRef({ x: 0, lean: 0 })
  useFrame(() => {
    const now = casting(live.current)
    const x = now ? now.haul.x / 1000 : live.current.x
    const y = now ? heightOf(now.ms) : HOVER
    if (!hook.current || !magnet.current || !rope.current || !swing.current || !mark.current || !wave.current) return
    hook.current.position.x = x
    magnet.current.position.y = y - BEAM
    // Spostandolo dondola un po', appeso al suo filo.
    const push = now ? 0 : Math.max(-0.16, Math.min(0.16, (x - old.current.x) * 1.4))
    old.current = { x, lean: old.current.lean * 0.86 + push * 0.14 }
    swing.current.rotation.z = reducedMotion ? 0 : -old.current.lean
    const top = y + 0.75
    rope.current.position.y = (top - BEAM) / 2
    rope.current.scale.y = BEAM - top
    mark.current.visible = !now || now.ms < DROP_MS
    mark.current.scale.setScalar(live.current.holding || reducedMotion ? 1 : 1 + 0.08 * Math.sin(live.current.t / 160))
    // L'onda dove ha toccato l'acqua.
    const age = now ? now.ms - DROP_MS : -1
    wave.current.visible = age > 0 && age < 520
    wave.current.scale.setScalar(0.4 + Math.max(0, age) / 400)
    ;(wave.current.material as MeshBasicMaterial).opacity = Math.max(0, 0.8 - age / 650)
  })
  return (
    <group ref={hook}>
      <group position={[0, BEAM, 0]}>
        <Model pack="fishing" name="trolley" />
      </group>
      <group ref={swing} position={[0, BEAM, 0]}>
        <mesh ref={rope}>
          <cylinderGeometry args={[0.03, 0.03, 1, 6]} />
          <meshBasicMaterial color="#33295c" />
        </mesh>
        <group ref={magnet} position={[0, HOVER - BEAM, 0]}>
          <Magnet />
        </group>
      </group>
      {/* Il mirino sull'acqua: si vede anche sopra ai premi. */}
      <group ref={mark} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh renderOrder={2}>
          <ringGeometry args={[MAGNET, MAGNET + 0.09, 28]} />
          <meshBasicMaterial color="#ffffff" transparent depthTest={false} side={DoubleSide} />
        </mesh>
        <mesh renderOrder={2}>
          <circleGeometry args={[0.055, 14]} />
          <meshBasicMaterial color="#e5344d" transparent depthTest={false} />
        </mesh>
      </group>
      <mesh ref={wave} position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <ringGeometry args={[0.5, 0.62, 32]} />
        <meshBasicMaterial color="#ffffff" transparent depthWrite={false} />
      </mesh>
    </group>
  )
}

type Props = { data: FishingData; live: RefObject<Live>; project: RefObject<Project | null> }

export default function TubScene({ data, live, project }: Props) {
  return (
    <Canvas flat dpr={[1, 2]} onCreated={quickStart} camera={{ fov: 24, near: 1, far: 220, position: [0, 20, 16] }}>
      <Frame corners={CORNERS} tilt={TILT} top={100} bottom={24} />
      <Sight project={project} />
      <Tub />
      {data.currents.map((current, ring) => (
        <Stream key={ring} ring={ring} current={current} live={live} />
      ))}
      {data.floaters.map((floater, n) => (
        <Floating key={n} data={data} n={n} floater={floater} live={live} />
      ))}
      {data.floaters.map(
        (floater, n) =>
          (floater.kind === 'corona' || floater.kind === 'stella') && <Bubbles key={n} data={data} n={n} floater={floater} live={live} />,
      )}
      <Crane live={live} />
    </Canvas>
  )
}
