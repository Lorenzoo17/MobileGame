import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { memo, useLayoutEffect, useRef, type RefObject } from 'react'
import { Plane, Raycaster, Vector2, Vector3, type Group } from 'three'
import { boxOf, JAM, LANES, LENGTH, SIZES, WIDTH, type Car, type Kind, type World } from '../../../../shared/traffic.ts'
import { Frame } from '../scene/Frame.tsx'
import { Kiosk, Tree } from '../scene/fairground.tsx'
import { Paint } from '../scene/Paint.tsx'
import { coatOf, LAWN, PAVING, ROAD } from './look.ts'
import { HIDDEN, Vehicle, type Rider } from './vehicles.tsx'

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

type Slab = { x?: number; z?: number; w: number; d: number; y?: number; h?: number; color: string }
/** Una lastra: prati, strade, marciapiedi. */
const Slab = ({ x = 0, z = 0, w, d, y = 0, h = 0.04, color }: Slab) => (
  <mesh position={[x, y, z]}>
    <boxGeometry args={[w, h, d]} />
    <Paint color={color} />
  </mesh>
)

const FULL_W = WIDTH / 1000 + 1.4
const FULL_L = LENGTH / 1000 + 1.4
const STREET_Z = -(LANES[2]!.at + LANES[3]!.at) / 2000
const TRACK_Z = -LANES[4]!.at / 1000

/** Una tenda a strisce sopra l'inizio o la fine di una strada: i veicoli ci spariscono sotto. */
function Awning({ x, z, w, d, stripes, high = 1.62 }: { x: number; z: number; w: number; d: number; stripes: number; high?: number }) {
  const wide = w > d
  const size = (wide ? w : d) / stripes
  return (
    <group position={[x, 0, z]}>
      {Array.from({ length: stripes }, (_, i) => {
        const at = (i + 0.5) * size - (wide ? w : d) / 2
        return (
          <mesh key={i} position={wide ? [at, high, 0] : [0, high, at]}>
            <boxGeometry args={wide ? [size, 0.2, d] : [w, 0.2, size]} />
            <Paint color={i % 2 ? '#fff4e0' : '#e5484d'} />
          </mesh>
        )
      })}
      {[-1, 1].map((side) => (
        <mesh key={side} position={wide ? [side * (w / 2 - 0.06), high / 2, 0] : [0, high / 2, side * (d / 2 - 0.06)]}>
          <boxGeometry args={wide ? [0.12, high, d * 0.8] : [w * 0.8, high, 0.12]} />
          <Paint color="#ffd43b" />
        </mesh>
      ))}
    </group>
  )
}

/** Una giostrina con i cavallucci che gira piano. */
function Carousel({ x, z }: { x: number; z: number }) {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (ref.current && !reducedMotion) ref.current.rotation.y = clock.elapsedTime * 0.6
  })
  return (
    <group position={[x, 0, z]}>
      <mesh position={[0, 0.09, 0]}>
        <cylinderGeometry args={[1.02, 1.08, 0.18, 18]} />
        <Paint color="#ffd43b" />
      </mesh>
      <group ref={ref}>
        <mesh position={[0, 0.6, 0]}>
          <cylinderGeometry args={[0.13, 0.13, 1, 8]} />
          <Paint color="#ff8270" />
        </mesh>
        {[0, 1, 2, 3].map((i) => {
          const a = (i * Math.PI) / 2
          return (
            <group key={i} position={[Math.cos(a) * 0.7, 0.48, Math.sin(a) * 0.7]} rotation={[0, -a, 0]}>
              <mesh>
                <boxGeometry args={[0.16, 0.2, 0.36]} />
                <Paint color={['#ffffff', '#ffa6d5', '#74ccff', '#c6ee52'][i]!} />
              </mesh>
            </group>
          )
        })}
        {Array.from({ length: 8 }, (_, i) => (
          <mesh key={i} position={[0, 1.24, 0]}>
            <coneGeometry args={[1.08, 0.5, 3, 1, false, (i * Math.PI) / 4, Math.PI / 4]} />
            <Paint color={i % 2 ? '#fff4e0' : '#e5484d'} />
          </mesh>
        ))}
      </group>
    </group>
  )
}

const Grounds = memo(function Grounds() {
  return (
    <>
      <Slab w={FULL_W + 30} d={FULL_L + 40} y={-0.1} color={LAWN} />
      {/* I marciapiedi sbordano un po' da ogni strada. */}
      <Slab w={3.7} d={FULL_L} y={-0.05} color={PAVING} />
      <Slab w={FULL_W} d={3.6} z={STREET_Z} y={-0.05} color={PAVING} />
      <Slab w={FULL_W} d={1.9} y={-0.05} color={PAVING} />
      <Slab w={3} d={FULL_L} y={-0.02} color={ROAD} />
      <Slab w={FULL_W} d={2.9} z={STREET_Z} y={-0.018} color={ROAD} />
      {/* La mezzeria, dove non c'è un attraversamento. */}
      {Array.from({ length: 19 }, (_, i) => i - 9)
        .filter((z) => Math.abs(z - STREET_Z) > 1.5 && Math.abs(z) > 1 && Math.abs(z - TRACK_Z) > 0.9)
        .map((z) => (
          <Slab key={z} w={0.09} d={0.5} z={z} y={0.004} color="#fff4e0" />
        ))}
      {Array.from({ length: 13 }, (_, i) => i - 6)
        .filter((x) => Math.abs(x) > 1.7)
        .map((x) => (
          <Slab key={x} w={0.5} d={0.09} x={x} z={STREET_Z} y={0.006} color="#fff4e0" />
        ))}
      {/* Le strisce. */}
      {[-1.2, -0.72, -0.24, 0.24, 0.72, 1.2].map((x) => (
        <Slab key={x} w={0.28} d={1.3} x={x} y={0.006} color="#ffffff" />
      ))}
      {/* Il binario: le traversine e le rotaie. */}
      {Array.from({ length: 21 }, (_, i) => (i - 10) * 0.6).map((x) => (
        <Slab key={x} w={0.22} d={1.1} x={x} z={TRACK_Z} y={0.002} color="#a5683a" />
      ))}
      {[-0.34, 0.34].map((z) => (
        <Slab key={z} w={FULL_W} d={0.09} z={TRACK_Z + z} y={0.04} h={0.06} color="#dfe6f2" />
      ))}
      {[-1, 1].map((side) => (
        <group key={side}>
          <Awning x={0} z={side * (HALF_L + HIDDEN)} w={3.3} d={0.95} stripes={7} />
          <Awning x={side * (HALF_W + HIDDEN)} z={STREET_Z} w={0.95} d={3.1} stripes={7} />
          <Awning x={side * (HALF_W + HIDDEN)} z={TRACK_Z} w={0.95} d={1.5} stripes={3} />
          <Awning x={side * (HALF_W + HIDDEN)} z={0} w={0.95} d={1.4} stripes={3} high={1.1} />
        </group>
      ))}
      <Carousel x={-3.7} z={-7.6} />
      <Kiosk x={3.3} z={-7.9} color="#74ccff" />
      <Kiosk x={-3.9} z={7.3} color="#ffa63d" />
      <Kiosk x={3.6} z={7.9} color="#ffa6d5" />
      <Tree x={4.9} z={-6.9} />
      <Tree x={2.4} z={-6.6} s={0.8} />
      <Tree x={-2.5} z={-6.4} s={0.75} />
      <Tree x={-4.6} z={-1.55} s={0.75} />
      <Tree x={3.1} z={-1.5} s={0.7} />
      <Tree x={-2.6} z={1.95} s={0.85} />
      <Tree x={4.4} z={2} />
      <Tree x={2.5} z={6.1} s={0.85} />
      <Tree x={-2.5} z={8.4} />
      <Tree x={5} z={6.2} s={0.8} />
      {/* Oltre l'incrocio, dove i telefoni più alti fanno vedere altro prato. */}
      <Tree x={-4.4} z={-11.6} s={1.1} />
      <Tree x={-1.6} z={-12.6} />
      <Tree x={3.4} z={-11.8} s={0.9} />
      <Tree x={4.8} z={-13.4} s={1.1} />
      <Tree x={-4.7} z={10.6} />
      <Tree x={-2.4} z={12} s={0.8} />
      <Tree x={2.7} z={11} s={0.9} />
      <Tree x={4.6} z={12.4} s={1.1} />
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
    <mesh rotation={[Math.PI / 2, Math.PI / 8, 0]}>
      <cylinderGeometry args={[0.52, 0.52, 0.07, 8]} />
      <meshBasicMaterial color="#ffffff" />
    </mesh>
    <mesh position={[0, 0, 0.05]} rotation={[Math.PI / 2, Math.PI / 8, 0]}>
      <cylinderGeometry args={[0.44, 0.44, 0.07, 8]} />
      <meshBasicMaterial color="#e5344d" />
    </mesh>
    <mesh position={[0, 0, 0.1]}>
      <boxGeometry args={[0.5, 0.15, 0.06]} />
      <meshBasicMaterial color="#ffffff" />
    </mesh>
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
    <group position={axis === 'x' ? [out, 1.86, -at / 1000] : [at / 1000, 1.86, -out]}>
      <group ref={ref}>
        {Array.from({ length: JAM }, (_, i) => (
          // Sempre sopra a tutto: non le copre neanche un segnale di stop.
          <mesh key={i} position={[(i - 1) * 0.4, 0, 0]} renderOrder={1}>
            <sphereGeometry args={[0.19, 12, 9]} />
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
        {[
          [1.5, '#ff5a3c', 0],
          [1.05, '#ffd43b', 0.03],
        ].map(([r, color, z]) =>
          [0, 1, 2, 3].map((i) => (
            <mesh key={`${color}${i}`} position={[0, 0, Number(z) + i * 0.004]} rotation={[0, 0, (i * Math.PI) / 6]}>
              <circleGeometry args={[Number(r), 3]} />
              <meshBasicMaterial color={String(color)} />
            </mesh>
          )),
        )}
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
    <Canvas flat dpr={[1, 2]} camera={{ fov: 21, near: 1, far: 220, position: [0, 40, 20] }}>
      <Frame corners={CORNERS} tilt={TILT} top={SIGN_PX} />
      <Pointer aim={aim} />
      <ambientLight intensity={1.7} />
      <directionalLight position={[-5, 12, 6]} intensity={2.1} />
      <Grounds />
      {world.cars.map((car) => (
        <Moving key={car.n} n={car.n} kind={car.kind} lane={car.lane} held={car.held} film={film} rider={riderOf(car.n)} />
      ))}
      {world.outside.map((queue, lane) => lane < 5 && <Lamps key={lane} lane={lane} count={queue.length} />)}
      {world.over && <Bang world={world} film={film} />}
    </Canvas>
  )
}
