import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { memo, useLayoutEffect, useRef, type RefObject } from 'react'
import { Plane, Raycaster, Vector2, Vector3, type Group } from 'three'
import { boxOf, JAM, LANES, LENGTH, SIZES, WIDTH, type Car, type Kind, type World } from '../../../../shared/traffic.ts'
import { Frame } from '../scene/Frame.tsx'
import { Model, Models, preload, type Spot } from '../scene/models.tsx'
import { quickStart } from '../scene/Toon.tsx'
import { Shadows } from '../scene/Shadow.tsx'
import { coatOf, LAWN } from './look.ts'
import { HIDDEN, Vehicle, type Rider } from './vehicles.tsx'

preload('fair', 'friends', 'traffic')

/*
 * L'incrocio in 3D, visto dall'alto e un po' da davanti. Un quadretto è un'unità; il fondo della mappa sta verso -z.
 * Chi c'è lo dice React; dove sta, a ogni fotogramma, si legge da `film`: così si muove tutto senza ridisegnare la pagina.
 */

/** I due scatti fra cui ci si trova, e quanto del prossimo è già passato. Dopo uno scontro, da quanti ms. */
export type Film = { before: World; after: World; part: number; crashed: number | null }
/** Da un punto dello schermo a uno dell'incrocio, in millesimi. */
export type Aim = (clientX: number, clientY: number) => [x: number, y: number] | null

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const HALF_W = WIDTH / 2000
const HALF_L = LENGTH / 2000
/** Quanto è inclinata la vista (90° = dall'alto), e quanto spazio resta in alto per il cartello, in punti. */
const TILT = (63 * Math.PI) / 180
const SIGN_PX = 62
const EDGE = 0.95

/** L'incrocio con le sue tende: deve entrarci tutto, su qualunque telefono. */
const CORNERS = [-1, 1].flatMap((x) =>
  [-1, 1].map((z): [number, number, number] => [x * (HALF_W + EDGE), z > 0 ? 0 : 1, z * (HALF_L + EDGE)]),
)

/** Da un punto dello schermo a uno dell'incrocio. */
function Pointer({ aim }: { aim: RefObject<Aim | null> }) {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  useLayoutEffect(() => {
    const ray = new Raycaster()
    const ground = new Plane(new Vector3(0, 1, 0), -0.4)
    const hit = new Vector3()
    gl.localClippingEnabled = true
    aim.current = (clientX, clientY) => {
      const area = gl.domElement.getBoundingClientRect()
      const at = new Vector2(((clientX - area.left) / area.width) * 2 - 1, 1 - ((clientY - area.top) / area.height) * 2)
      ray.setFromCamera(at, camera)
      return ray.ray.intersectPlane(ground, hit) ? [hit.x * 1000, -hit.z * 1000] : null
    }
  }, [camera, gl, aim])
  return null
}

// ---------------------------------------------------------------- La mappa

const STREET_Z = -(LANES[2]!.at + LANES[3]!.at) / 2000
const TRACK_Z = -LANES[4]!.at / 1000
const GRASS_Y = -0.08

/** Una giostrina con i cavallucci che gira piano. */
function Carousel({ x, z }: { x: number; z: number }) {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (ref.current && !reducedMotion) ref.current.rotation.y = clock.elapsedTime * 0.6
  })
  return (
    <group position={[x, GRASS_Y, z]}>
      <Model pack="traffic" name="carousel-base" />
      <group ref={ref}>
        <Model pack="traffic" name="carousel" />
      </group>
    </group>
  )
}

const TREES: Spot[] = [
  [4.9, -6.9, 1],
  [2.4, -6.6, 0.8],
  [-2.5, -6.4, 0.75],
  [-4.6, -1.55, 0.75],
  [3.1, -1.5, 0.7],
  [-2.6, 1.95, 0.85],
  [4.4, 2, 1],
  [2.5, 6.1, 0.85],
  [-2.5, 8.4, 1],
  [5, 6.2, 0.8],
  // Oltre l'incrocio, dove i telefoni più alti fanno vedere altro prato.
  [-4.4, -11.6, 1.1],
  [-1.6, -12.6, 1],
  [3.4, -11.8, 0.9],
  [4.8, -13.4, 1.1],
  [-4.7, 10.6, 1],
  [-2.4, 12, 0.8],
  [2.7, 11, 0.9],
  [4.6, 12.4, 1.1],
].map(([x, z, s], i) => ({ x: x!, z: z!, s: s!, turn: i * 1.7 }))
const KIOSKS = [
  { x: 3.3, z: -7.9, color: '#74ccff' },
  { x: -3.9, z: 7.3, color: '#ffa63d' },
  { x: 3.6, z: 7.9, color: '#ffa6d5' },
]
const TUFTS: Spot[] = [[-3.4, -1.9], [4.2, -1.3], [-4.9, 1.7], [2.7, 2.4], [-4.8, 6.1], [2.4, 7.4], [-2.3, 6.6], [4.7, 9], [-2.4, -8.7], [4.6, -8.9], [2.3, -9.2], [-5.1, 2.3], [5.1, -1.8], [-3, 10.2], [3.3, -10.5]].map(([x, z], i) => ({ x: x!, z: z!, turn: i * 1.3, s: 1.5 })) // prettier-ignore
const FLOWERS = ['#ffffff', '#ffa6d5', '#ffd43b'].map((color, k) => ({
  color,
  spots: [[-3.7, 1.6], [3.4, 1.7], [-3.2, -1.4], [5.1, 1.5], [-5.2, -1.9], [2.3, -8.4], [-2.7, 9.6], [4.9, 7.4], [2.4, 9.4]] // prettier-ignore
    .filter((_, i) => i % 3 === k)
    .map(([x, z]) => ({ x: x!, z: z!, s: 1.5 })),
}))
const SHADES = [
  ...TREES.map(({ x, z, s = 1 }) => ({ x, z, w: 1.25 * s })),
  ...KIOSKS.map(({ x, z }) => ({ x, z, w: 1.6 })),
  { x: -3.7, z: -7.6, w: 2.7 },
]
/** Le tende all'inizio e alla fine di ogni strada. */
const GATES = [-1, 1].flatMap((side) => [
  { name: 'gate-avenue', x: 0, z: side * (HALF_L + HIDDEN), turn: 0 },
  { name: 'gate-street', x: side * (HALF_W + HIDDEN), z: STREET_Z, turn: Math.PI / 2 },
  { name: 'gate-rail', x: side * (HALF_W + HIDDEN), z: TRACK_Z, turn: Math.PI / 2 },
  { name: 'gate-walk', x: side * (HALF_W + HIDDEN), z: 0, turn: Math.PI / 2 },
])

const Grounds = memo(function Grounds() {
  return (
    <>
      <mesh position={[0, GRASS_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[45, 60]} />
        <meshBasicMaterial color={LAWN} />
      </mesh>
      <Shadows spots={SHADES} y={GRASS_Y + 0.008} />
      <Model pack="traffic" name="streets" />
      <group position={[0, GRASS_Y, 0]}>
        <Models pack="fair" name="tree" spots={TREES} />
        <Models pack="fair" name="tuft" spots={TUFTS} />
        {FLOWERS.map(({ color, spots }) => (
          <Models key={color} pack="fair" name="flower" tint={color} spots={spots} />
        ))}
        {KIOSKS.map(({ x, z, color }) => (
          <group key={color} position={[x, 0, z]}>
            <Model pack="fair" name="kiosk" tint={color} />
          </group>
        ))}
      </group>
      {GATES.map(({ name, x, z, turn }) => (
        <group key={`${name}${x}${z}`} position={[x, 0, z]} rotation={[0, turn, 0]}>
          <Model pack="traffic" name={name} />
        </group>
      ))}
      <Carousel x={-3.7} z={-7.6} />
    </>
  )
})

// ---------------------------------------------------------------- Chi si muove

const sizeOf = (kind: Kind) => SIZES[kind].long / 1000
const turnOf = (lane: number) => {
  const { axis, dir } = LANES[lane]!
  return axis === 'x' ? (dir > 0 ? 0 : Math.PI) : (dir * Math.PI) / 2
}

type Riders = (n: number) => Rider

/** Un veicolo al suo posto: fra uno scatto e l'altro si disegna a metà strada. */
function Moving({ n, kind, lane, held, film, rider }: Pick<Car, 'n' | 'kind' | 'lane' | 'held'> & { film: RefObject<Film>; rider: Rider }) {
  const ref = useRef<Group>(null)
  const inner = useRef<Group>(null)
  const { axis, at, dir, length } = LANES[lane]!
  useFrame(() => {
    const { before, after, part, crashed } = film.current
    const now = after.cars.find((c) => c.n === n)
    const group = ref.current
    if (!now || !group || !inner.current) return
    const old = before.cars.find((c) => c.n === n)?.pos ?? now.pos
    const pos = (old + (now.pos - old) * part) / 1000
    const along = dir * (pos - length / 2000 - sizeOf(kind) / 2)
    if (axis === 'x') group.position.set(along, 0, -at / 1000)
    else group.position.set(at / 1000, 0, -along)

    const end = after.over
    const hurt = crashed !== null && end?.why === 'scontro' && (end.a === n || end.b === n)
    const t = Math.min(1, (crashed ?? 0) / 420)
    if (hurt) {
      // Un saltello all'indietro, e si resta un po' di traverso.
      inner.current.position.set(-0.3 * t, reducedMotion ? 0 : Math.sin(t * Math.PI) * 0.7, 0)
      inner.current.rotation.set(0.12 * t, (end.a === n ? 0.5 : -0.4) * t, 0.1 * t)
    } else if (kind === 'persona' && !reducedMotion) inner.current.position.y = Math.abs(Math.sin(pos * 7)) * 0.1
    // Chi frena si abbassa sul muso, chi parte si alza.
    else
      inner.current.rotation.z = reducedMotion
        ? 0
        : Math.max(-0.05, Math.min(0.05, (now.v - (before.cars.find((c) => c.n === n)?.v ?? now.v)) * 0.005))
  })
  return (
    <group ref={ref} position={[0, -9, 0]}>
      <group rotation={[0, turnOf(lane), 0]}>
        <group ref={inner}>
          <Vehicle kind={kind} coat={coatOf(n, kind)} color={rider.color} shape={rider.shape} />
        </group>
      </group>
      {held && <Halt kind={kind} />}
    </group>
  )
}

/** Il segnale di stop sopra chi è stato fermato: si legge anche da lontano. */
const Halt = ({ kind }: { kind: Kind }) => (
  <group position={[0, kind === 'furgone' ? 2 : 1.65, 0]} rotation={[-TILT, 0, 0]}>
    <Model pack="traffic" name="halt" />
  </group>
)

const LAMPS = ['#ffd43b', '#ffa63d', '#ff2f4e']
/** Le lampadine sulla tenda d'ingresso: una accesa per ogni veicolo che aspetta fuori. */
function Lamps({ lane, count }: { lane: number; count: number }) {
  const ref = useRef<Group>(null)
  const { axis, at, dir } = LANES[lane]!
  const out = -dir * ((axis === 'x' ? HALF_W : HALF_L) + HIDDEN)
  useFrame(({ clock }) => {
    // Ne manca una sola: lampeggia.
    if (ref.current) ref.current.scale.setScalar(count >= JAM - 1 ? 1.35 + (reducedMotion ? 0 : 0.2 * Math.sin(clock.elapsedTime * 11)) : 1)
  })
  return (
    <group position={axis === 'x' ? [out, 1.9, -at / 1000] : [at / 1000, 1.9, -out]}>
      <group position={[0, -0.12, 0]}>
        <Model pack="traffic" name="board" />
      </group>
      <group ref={ref}>
        {Array.from({ length: JAM }, (_, i) => (
          // Sempre sopra a tutto: non le copre neanche un segnale di stop.
          <mesh key={i} position={[(i - 1) * 0.4, 0, 0]} renderOrder={1}>
            <sphereGeometry args={[0.15, 18, 12]} />
            <meshBasicMaterial color={i < count ? LAMPS[Math.min(count, JAM) - 1] : '#4a4270'} depthTest={false} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

/** La stella dello scontro. */
function Bang({ world, film }: { world: World; film: RefObject<Film> }) {
  const ref = useRef<Group>(null)
  useFrame(() => {
    ref.current?.scale.setScalar(Math.min(1, (film.current.crashed ?? 0) / 160) || 0.01)
  })
  if (world.over?.why !== 'scontro') return null
  const { a, b } = world.over
  const [first, second] = [a, b].map((n) => boxOf(world.cars.find((c) => c.n === n)!)) as [
    ReturnType<typeof boxOf>,
    ReturnType<typeof boxOf>,
  ]
  const x = (Math.max(first.x0, second.x0) + Math.min(first.x1, second.x1)) / 2000
  const y = (Math.max(first.y0, second.y0) + Math.min(first.y1, second.y1)) / 2000
  return (
    <group position={[x, 1.9, -y]} rotation={[-TILT, 0, 0]}>
      <group ref={ref}>
        <Model pack="traffic" name="bang" />
      </group>
    </group>
  )
}

type Props = {
  world: World
  film: RefObject<Film>
  aim: RefObject<Aim | null>
  riderOf: Riders
}

export default function CrossingScene({ world, film, aim, riderOf }: Props) {
  return (
    <Canvas flat dpr={[1, 2]} onCreated={quickStart} camera={{ fov: 21, near: 1, far: 220, position: [0, 40, 20] }}>
      <Frame corners={CORNERS} tilt={TILT} top={SIGN_PX} />
      <Pointer aim={aim} />
      <Grounds />
      {world.cars.map((car) => (
        <Moving key={car.n} n={car.n} kind={car.kind} lane={car.lane} held={car.held} film={film} rider={riderOf(car.n)} />
      ))}
      {world.outside.map((queue, lane) => lane < 5 && <Lamps key={lane} lane={lane} count={queue.length} />)}
      {world.over && <Bang world={world} film={film} />}
    </Canvas>
  )
}
