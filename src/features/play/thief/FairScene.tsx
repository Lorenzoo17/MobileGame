import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { memo, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  Plane,
  Raycaster,
  SRGBColorSpace,
  Vector2,
  Vector3,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
  type Sprite,
} from 'three'
import { ALARM, guardAt, HALF, placeOf, ROWS, SPOTS, type Guard, type ThiefLevel, type World } from '../../../../shared/thief.ts'
import { Frame } from '../scene/Frame.tsx'
import { Tree } from '../scene/fairground.tsx'
import { Paint } from '../scene/Paint.tsx'
import { Friend, type Rider } from '../traffic/vehicles.tsx'
import { across, ALERT, beamOf, between, deep, fromScene, heading, HEDGE, INK, NIGHT, OPEN, RAYS, SWEETS, TILES, TORCH } from './look.ts'

/*
 * La fiera di notte in 3D isometrico: le caselle sono rombi, così la mappa riempie il telefono in piedi. Chi c'è lo dice
 * React; dove sta, a ogni fotogramma, si legge da `film`: così si muove tutto senza ridisegnare la pagina.
 */

/** I due scatti fra cui ci si trova, e quanto del prossimo è già passato. */
export type Film = { before: World; after: World; part: number }
/** Da un punto dello schermo a uno della mappa. */
export type Aim = (clientX: number, clientY: number) => [x: number, y: number] | null

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const TILT = (57 * Math.PI) / 180
const SIGN_PX = 80
const HINT_PX = 10
const H = Math.SQRT1_2
const WIDE = HALF * H
const LONG = ((ROWS - 1) / 2) * H
const CORNERS = [-1, 1].flatMap((x) =>
  [-1, 1].map((z): [number, number, number] => [x * (WIDE + 0.72), z > 0 ? 0 : 1.1, z * (LONG + 0.72)]),
)
const TILTED = -Math.PI / 4

function Pointer({ aim }: { aim: RefObject<Aim | null> }) {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  useLayoutEffect(() => {
    const ray = new Raycaster()
    const ground = new Plane(new Vector3(0, 1, 0), -0.15)
    const hit = new Vector3()
    aim.current = (clientX, clientY) => {
      const area = gl.domElement.getBoundingClientRect()
      ray.setFromCamera(new Vector2(((clientX - area.left) / area.width) * 2 - 1, 1 - ((clientY - area.top) / area.height) * 2), camera)
      return ray.ray.intersectPlane(ground, hit) ? fromScene(hit.x, hit.z) : null
    }
  }, [camera, gl, aim])
  return null
}

type XYZ = [number, number, number]
const Box = ({ at, size, color }: { at: XYZ; size: XYZ; color: string }) => (
  <mesh position={at}>
    <boxGeometry args={size} />
    <Paint color={color} />
  </mesh>
)
/** Mette qualcosa su una casella della mappa. */
const On = ({ spot, children }: { spot: number; children: ReactNode }) => {
  const { x, y } = SPOTS[spot]!
  return <group position={[across(x, y), 0, deep(x, y)]}>{children}</group>
}

// ---------------------------------------------------------------- Le scritte

const labels = new Map<string, CanvasTexture>()
/** Una targhetta con una scritta: disegnata una volta sola. */
function labelOf(text: string, color: string, ink: string) {
  const key = text + color
  const known = labels.get(key)
  if (known) return known
  const canvas = document.createElement('canvas')
  canvas.width = text.length > 3 ? 256 : 128
  canvas.height = 80
  const pen = canvas.getContext('2d')!
  pen.fillStyle = INK
  pen.beginPath()
  pen.roundRect(0, 0, canvas.width, 80, 34)
  pen.fill()
  pen.fillStyle = color
  pen.beginPath()
  pen.roundRect(7, 7, canvas.width - 14, 66, 27)
  pen.fill()
  pen.fillStyle = ink
  pen.font = `900 52px ${getComputedStyle(document.body).fontFamily}`
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillText(text, canvas.width / 2, 43)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  labels.set(key, texture)
  return texture
}
const Label = ({ text, color, at, size = 0.42, ink = INK }: { text: string; color: string; at: XYZ; size?: number; ink?: string }) => (
  <sprite position={at} scale={[(text.length > 3 ? 3.2 : 1.6) * size, size, 1]} renderOrder={5}>
    <spriteMaterial map={labelOf(text, color, ink)} depthTest={false} transparent toneMapped={false} />
  </sprite>
)

// ---------------------------------------------------------------- La fiera

const Bush = ({ u, v, light }: { u: number; v: number; light: string }) => (
  <group position={[u * H, 0, ((ROWS - 1) / 2 - v) * H]}>
    <mesh position={[0, 0.2, 0]}>
      <icosahedronGeometry args={[0.4]} />
      <Paint color={HEDGE} />
    </mesh>
    <mesh position={[0, 0.62, 0]}>
      <sphereGeometry args={[0.09, 10, 8]} />
      <meshBasicMaterial color={light} />
    </mesh>
  </group>
)
const LIGHTS = ['#ffd43b', '#ff8270', '#74ccff', '#ffa6d5']

/** Un tendone a spicchi, fuori dalla siepe. */
const Tent = ({ x, z, color }: { x: number; z: number; color: string }) => (
  <group position={[x, 0, z]}>
    <mesh position={[0, 0.45, 0]}>
      <cylinderGeometry args={[1, 1, 0.9, 12]} />
      <Paint color="#fff4e0" />
    </mesh>
    {Array.from({ length: 8 }, (_, i) => (
      <mesh key={i} position={[0, 1.3, 0]}>
        <coneGeometry args={[1.2, 0.8, 3, 1, false, (i * Math.PI) / 4, Math.PI / 4]} />
        <Paint color={i % 2 ? '#fff4e0' : color} />
      </mesh>
    ))}
    <mesh position={[0, 1.76, 0]}>
      <sphereGeometry args={[0.12, 10, 8]} />
      <meshBasicMaterial color="#ffd43b" />
    </mesh>
  </group>
)

const Grounds = memo(function Grounds({ start, exit }: { start: number; exit: number }) {
  const edges = Array.from({ length: ROWS + 2 }, (_, i) => i - 1).flatMap((v) =>
    (v === -1 || v === ROWS ? [-5, -3, -1, 1, 3, 5, -4, -2, 0, 2, 4] : [-5, 5])
      .filter((u) => (u + v) % 2 === 0)
      // Dove si entra e dove si esce la siepe è aperta.
      .filter((u) => !(v < 0 && Math.abs(u - SPOTS[start]!.u) < 2) && !(v === ROWS && Math.abs(u - SPOTS[exit]!.u) < 2))
      .map((u) => ({ u, v })),
  )
  return (
    <>
      <mesh position={[0, -0.12, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[60, 80]} />
        <meshBasicMaterial color={NIGHT} />
      </mesh>
      {SPOTS.map(({ x, y, v }, i) => (
        <mesh key={i} position={[across(x, y), -0.05, deep(x, y)]} rotation={[0, TILTED, 0]}>
          <boxGeometry args={[1, 0.1, 1]} />
          <Paint color={TILES[v % 2]!} />
        </mesh>
      ))}
      {edges.map(({ u, v }, i) => (
        <Bush key={`${u},${v}`} u={u} v={v} light={LIGHTS[i % 4]!} />
      ))}
      <Tent x={-2.9} z={-LONG - 2.6} color="#ff8270" />
      <Tent x={0.2} z={-LONG - 3.6} color="#74ccff" />
      <Tent x={3} z={-LONG - 2.5} color="#ffa63d" />
      <Tree x={-1.3} z={-LONG - 2} s={0.9} />
      <Tree x={1.7} z={-LONG - 2.1} s={0.8} />
      <Tree x={-3.4} z={LONG + 2} />
      <Tree x={-1.9} z={LONG + 2.9} s={0.8} />
      <Tree x={2.4} z={LONG + 2.2} s={0.9} />
      <Tree x={3.6} z={LONG + 3.2} />
    </>
  )
})

const Crate = () => (
  <group rotation={[0, TILTED, 0]}>
    <Box at={[0, 0.36, 0]} size={[0.8, 0.72, 0.8]} color="#d99a55" />
    {[0.09, 0.63].map((y) => (
      <Box key={y} at={[0, y, 0]} size={[0.88, 0.14, 0.88]} color="#a5683a" />
    ))}
  </group>
)
/** Una bancarella lunga due caselle, con la tendina a strisce. */
const Stall = ({ a, b, color }: { a: number; b: number; color: string }) => {
  const [p, q] = [SPOTS[a]!, SPOTS[b]!]
  const [x, y] = [(p.x + q.x) / 2, (p.y + q.y) / 2]
  return (
    <group position={[across(x, y), 0, deep(x, y)]} rotation={[0, p.x === q.x ? -TILTED + Math.PI / 2 : -TILTED, 0]}>
      <Box at={[0, 0.28, 0]} size={[1.76, 0.56, 0.74]} color="#fff4e0" />
      <Box at={[0, 0.3, 0]} size={[1.8, 0.12, 0.78]} color={INK} />
      {Array.from({ length: 6 }, (_, i) => (
        <Box key={i} at={[(i - 2.5) * 0.31, 0.72, 0]} size={[0.31, 0.2, 0.92]} color={i % 2 ? '#fff4e0' : color} />
      ))}
    </group>
  )
}

function Walls({ level }: { level: ThiefLevel }) {
  const stalls = level.walls.filter(([, kind]) => kind === 1).map(([spot]) => spot)
  return (
    <>
      {level.walls
        .filter(([, kind]) => kind === 0)
        .map(([spot]) => (
          <On key={spot} spot={spot}>
            <Crate />
          </On>
        ))}
      {stalls.map((spot, i) => i % 2 === 0 && <Stall key={spot} a={spot} b={stalls[i + 1]!} color={LIGHTS[(i / 2) % 4]!} />)}
    </>
  )
}

// ---------------------------------------------------------------- Le caramelle e l'uscita

function Sweet({ coins }: { coins: number }) {
  const color = SWEETS[coins]?.color ?? '#ffd43b'
  const ball = (at: XYZ, r: number, tint = color) => (
    <mesh position={at}>
      <sphereGeometry args={[r, 14, 10]} />
      <Paint color={tint} />
    </mesh>
  )
  const stick = <Box at={[0, 0.2, 0]} size={[0.07, 0.4, 0.07]} color="#ffffff" />
  if (coins === 20)
    return (
      <>
        {stick}
        <mesh position={[0, 0.52, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.25, 0.25, 0.12, 20]} />
          <Paint color={color} />
        </mesh>
        <mesh position={[0, 0.52, 0]}>
          <torusGeometry args={[0.13, 0.035, 8, 20]} />
          <Paint color="#ffffff" />
        </mesh>
      </>
    )
  if (coins === 30)
    return (
      <mesh position={[0, 0.42, 0]}>
        <torusGeometry args={[0.19, 0.11, 10, 20]} />
        <Paint color={color} />
      </mesh>
    )
  if (coins === 40)
    return (
      <>
        {stick}
        {ball([0, 0.5, 0], 0.22)}
        {ball([0.14, 0.42, 0], 0.16)}
        {ball([-0.14, 0.42, 0], 0.16)}
        {ball([0, 0.68, 0], 0.15)}
      </>
    )
  if (coins === 50)
    return (
      <>
        <mesh position={[0, 0.3, 0]}>
          <cylinderGeometry args={[0.22, 0.22, 0.42, 16]} />
          <Paint color={color} />
        </mesh>
        <mesh position={[0, 0.56, 0]}>
          <cylinderGeometry args={[0.25, 0.25, 0.1, 16]} />
          <Paint color="#e5344d" />
        </mesh>
        {ball([0, 0.66, 0], 0.07, '#e5344d')}
        <Box at={[0, 0.3, 0]} size={[0.3, 0.2, 0.34]} color="#ffffff" />
      </>
    )
  return (
    <>
      {ball([0, 0.38, 0], 0.18)}
      {[-1, 1].map((side) => (
        <mesh key={side} position={[side * 0.25, 0.38, 0]} rotation={[0, 0, (side * Math.PI) / 2]}>
          <coneGeometry args={[0.13, 0.18, 8]} />
          <Paint color="#ffffff" />
        </mesh>
      ))}
    </>
  )
}
function CandyOn({ spot, coins }: { spot: number; coins: number }) {
  const ref = useRef<Group>(null)
  useFrame(({ clock }) => {
    if (!ref.current || calm) return
    ref.current.rotation.y = Math.sin(clock.elapsedTime * 1.6 + spot) * 0.5
    ref.current.position.y = 0.06 + 0.05 * Math.sin(clock.elapsedTime * 3 + spot)
  })
  return (
    <On spot={spot}>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.36, 24]} />
        <meshBasicMaterial color={INK} transparent opacity={0.45} />
      </mesh>
      <group ref={ref}>
        <Sweet coins={coins} />
      </group>
      <Label text={String(coins)} color="#ffffff" at={[0, 1.02, 0]} size={0.36} />
    </On>
  )
}

/** Il cancello dell'uscita: rosso finché il sacco è vuoto, poi verde. */
function Exit({ spot, ready }: { spot: number; ready: boolean }) {
  const glow = useRef<Mesh>(null)
  const color = ready ? OPEN : '#8a7be0'
  useFrame(({ clock }) => {
    if (glow.current) glow.current.scale.setScalar(ready && !calm ? 1 + 0.08 * Math.sin(clock.elapsedTime * 5) : 1)
  })
  return (
    <On spot={spot}>
      <mesh ref={glow} position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.6, 4]} />
        <meshBasicMaterial color={color} />
      </mesh>
      {[-0.72, 0.72].map((x) => (
        <Box key={x} at={[x, 0.5, -0.72]} size={[0.16, 1, 0.16]} color="#ffd43b" />
      ))}
      <Box at={[0, 1.05, -0.72]} size={[1.7, 0.2, 0.2]} color={ready ? OPEN : '#e5344d'} />
      <Label text="Uscita" color={ready ? OPEN : '#d8d2f5'} at={[0, 1.05, -0.6]} size={0.46} />
    </On>
  )
}

// ---------------------------------------------------------------- Chi si muove

const calmColor = new Color(TORCH)
const alertColor = new Color(ALERT)

/** Un guardiano con la sua torcia: la luce sul terreno è proprio quello che vede. */
function Watchman({ guard, n, level, film }: { guard: Guard; n: number; level: ThiefLevel; film: RefObject<Film> }) {
  const body = useRef<Group>(null)
  const inner = useRef<Group>(null)
  const light = useRef<MeshBasicMaterial>(null)
  const mark = useRef<Sprite>(null)
  const beam = useMemo(() => {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array((RAYS + 2) * 3), 3))
    geometry.setIndex(Array.from({ length: RAYS }, (_, i) => [0, i + 1, i + 2]).flat())
    return geometry
  }, [])
  useLayoutEffect(() => () => beam.dispose(), [beam])
  useFrame(() => {
    const { before, after, part } = film.current
    const pose = between(guardAt(guard, before.tick - before.since), guardAt(guard, after.tick - after.since), part)
    const position = beam.getAttribute('position') as BufferAttribute
    position.setXYZ(0, across(pose.x, pose.y), 0.03, deep(pose.x, pose.y))
    beamOf(level, pose).forEach(([x, y], i) => position.setXYZ(i + 1, across(x, y), 0.03, deep(x, y)))
    position.needsUpdate = true
    const alarm = (after.alarm[n] ?? 0) / ALARM
    light.current?.color.lerpColors(calmColor, alertColor, Math.min(1, alarm * 1.4))
    if (light.current) light.current.opacity = 0.62 + 0.15 * alarm
    if (mark.current) {
      mark.current.visible = alarm > 0
      mark.current.scale.setScalar(0.5 + 0.4 * alarm)
    }
    body.current?.position.set(across(pose.x, pose.y), 0, deep(pose.x, pose.y))
    if (body.current) body.current.rotation.y = heading(pose.turn)
    if (inner.current && !calm) inner.current.position.y = Math.abs(Math.sin((pose.x + pose.y) * 5)) * 0.06
  })
  return (
    <>
      <mesh geometry={beam} frustumCulled={false} renderOrder={1}>
        <meshBasicMaterial ref={light} color={TORCH} transparent opacity={0.62} depthWrite={false} side={2} />
      </mesh>
      <group ref={body}>
        <group ref={inner}>
          <mesh position={[0, 0.3, 0]}>
            <cylinderGeometry args={[0.22, 0.28, 0.6, 12]} />
            <Paint color="#2f6fd6" />
          </mesh>
          <Box at={[0, 0.3, 0]} size={[0.58, 0.09, 0.5]} color={INK} />
          <mesh position={[0, 0.74, 0]}>
            <sphereGeometry args={[0.24, 14, 10]} />
            <Paint color="#ffd9b0" />
          </mesh>
          {[-0.09, 0.09].map((z) => (
            <mesh key={z} position={[0.21, 0.76, z]}>
              <sphereGeometry args={[0.04, 8, 6]} />
              <Paint color={INK} />
            </mesh>
          ))}
          <mesh position={[0, 0.93, 0]}>
            <cylinderGeometry args={[0.26, 0.24, 0.14, 14]} />
            <Paint color="#1f4fa8" />
          </mesh>
          <Box at={[0.24, 0.87, 0]} size={[0.24, 0.04, 0.34]} color={INK} />
          <Box at={[0.36, 0.42, 0.2]} size={[0.34, 0.12, 0.12]} color="#ffd43b" />
        </group>
        <sprite ref={mark} position={[0, 1.5, 0]} renderOrder={6} visible={false}>
          <spriteMaterial map={labelOf('!', ALERT, '#ffffff')} depthTest={false} transparent toneMapped={false} />
        </sprite>
      </group>
    </>
  )
}

/** Il ladro: il mostriciattolo di chi gioca, con la mascherina e il sacco che si gonfia. */
function Thief({ film, rider, bag }: { film: RefObject<Film>; rider: Rider; bag: number }) {
  const body = useRef<Group>(null)
  const inner = useRef<Group>(null)
  const rest = useRef(0)
  const turn = useRef(-Math.PI / 2)
  useFrame((_, dt) => {
    const { before, after, part } = film.current
    const [a, b] = [placeOf(before.me), placeOf(after.me)]
    // Dopo un tocco si riparte da dove si è: niente salti fra un livello e l'altro.
    const same = before.level === after.level
    const [x, y] = same ? [a.x + (b.x - a.x) * part, a.y + (b.y - a.y) * part] : [b.x, b.y]
    if (!body.current || !inner.current) return
    body.current.position.set(across(x, y), 0, deep(x, y))
    const { from, to, long } = after.me
    rest.current = long ? 0 : rest.current + dt
    // Quando sta fermo si gira verso chi gioca.
    if (long || rest.current > 0.35) {
      const [p, q] = [SPOTS[from]!, SPOTS[to]!]
      const aim = long ? Math.atan2(deep(p.x, p.y) - deep(q.x, q.y), across(q.x, q.y) - across(p.x, p.y)) : -Math.PI / 2
      const off = Math.atan2(Math.sin(aim - turn.current), Math.cos(aim - turn.current))
      turn.current += off * Math.min(1, dt * (long ? 16 : 7))
    }
    body.current.rotation.y = turn.current
    inner.current.position.y = long && !calm ? Math.abs(Math.sin(performance.now() / 85)) * 0.1 : 0
  })
  const sack = 0.13 + 0.035 * bag
  return (
    <group ref={body}>
      <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        <ringGeometry args={[0.42, 0.5, 28]} />
        <meshBasicMaterial color="#ffffff" />
      </mesh>
      <group ref={inner}>
        <Friend at={[0, 0.4, 0]} size={0.39} color={rider.color} shape={rider.shape} mask />
        {bag > 0 && (
          <group position={[-0.4, 0.44, 0]}>
            <mesh>
              <sphereGeometry args={[sack, 12, 9]} />
              <Paint color="#c98a4b" />
            </mesh>
            <mesh position={[0, sack, 0]}>
              <coneGeometry args={[0.09, 0.14, 8]} />
              <Paint color="#e5344d" />
            </mesh>
          </group>
        )}
      </group>
    </group>
  )
}

/** Dove si sta andando: un cerchio sulla meta e i puntini della strada. */
function Route({ path }: { path: number[] }) {
  return path.map((spot, i) => (
    <On key={spot} spot={spot}>
      <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={2}>
        {i === path.length - 1 ? <ringGeometry args={[0.2, 0.32, 24]} /> : <circleGeometry args={[0.09, 14]} />}
        <meshBasicMaterial color="#ffffff" transparent opacity={0.9} />
      </mesh>
    </On>
  ))
}

type Props = { level: ThiefLevel; world: World; film: RefObject<Film>; aim: RefObject<Aim | null>; rider: Rider }

export default function FairScene({ level, world, film, aim, rider }: Props) {
  const { me, path, bag } = world
  return (
    <Canvas flat dpr={[1, 2]} camera={{ fov: 16, near: 1, far: 260, position: [0, 40, 20] }}>
      <Frame corners={CORNERS} tilt={TILT} top={SIGN_PX} bottom={HINT_PX} />
      <Pointer aim={aim} />
      <ambientLight intensity={1.5} color="#e6e0ff" />
      <directionalLight position={[-5, 12, 6]} intensity={1.9} />
      <Grounds start={level.start} exit={level.exit} />
      <Walls level={level} />
      <Exit spot={level.exit} ready={bag.length > 0} />
      {level.candies.map(({ spot, coins }, i) => !bag.includes(i) && <CandyOn key={spot} spot={spot} coins={coins} />)}
      {level.guards.map((guard, i) => (
        <Watchman key={`${world.level}-${i}`} guard={guard} n={i} level={level} film={film} />
      ))}
      <Route path={me.long ? [me.to, ...path] : path} />
      <Thief film={film} rider={rider} bag={bag.length} />
    </Canvas>
  )
}
