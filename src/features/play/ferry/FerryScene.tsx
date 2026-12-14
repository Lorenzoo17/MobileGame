import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { OrthographicCamera, type Group } from 'three'
import { getStop, type FerryMap, type FerryStop } from '../../../../shared/ferry.ts'
import { Boat } from '../scene/Boat.tsx'
import { Paint } from '../scene/Paint.tsx'
import { CAMERA_POSITION, dockOf, landOf, type Point } from './layout.ts'

const SPEED = 5
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

function CameraZoom({ zoom }: { zoom: number }) {
  const camera = useThree((state) => state.camera)
  useLayoutEffect(() => {
    if (!(camera instanceof OrthographicCamera)) return
    camera.zoom = zoom
    camera.updateProjectionMatrix()
  }, [camera, zoom])
  return null
}

const Palm = () => (
  <>
    <mesh position={[0, 0.42, -0.12]} rotation={[0, 0, 0.15]}><cylinderGeometry args={[0.045, 0.06, 0.6, 6]} /><Paint color="#a5683a" /></mesh>
    <mesh position={[-0.05, 0.78, -0.12]}><coneGeometry args={[0.34, 0.24, 6]} /><Paint color="#1f9d5a" /></mesh>
  </>
)

const House = () => (
  <>
    <mesh position={[0, 0.34, -0.14]}><boxGeometry args={[0.4, 0.34, 0.34]} /><Paint color="#fff4e0" /></mesh>
    <mesh position={[0, 0.63, -0.14]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[0.36, 0.26, 4]} /><Paint color="#ff5a5f" /></mesh>
  </>
)

const Pine = () => (
  <>
    <mesh position={[0, 0.42, -0.14]}><coneGeometry args={[0.28, 0.42, 7]} /><Paint color="#17834a" /></mesh>
    <mesh position={[0, 0.72, -0.14]}><coneGeometry args={[0.2, 0.36, 7]} /><Paint color="#1f9d5a" /></mesh>
  </>
)

const DECORATIONS = [Palm, House, Pine]

function Island({ map, stop }: { map: FerryMap; stop: FerryStop }) {
  const { x, z } = landOf(map, stop)
  const Decoration = DECORATIONS[map.stops.indexOf(stop) % DECORATIONS.length]
  return (
    <group position={[x, 0, z]}>
      <mesh><cylinderGeometry args={[0.52, 0.6, 0.16, 9]} /><Paint color="#ffe0a3" /></mesh>
      <mesh position={[0, 0.12, 0]}><cylinderGeometry args={[0.4, 0.46, 0.12, 9]} /><Paint color="#5fd07a" /></mesh>
      <Decoration />
    </group>
  )
}

const Harbour = ({ at }: { at: Point }) => (
  <group position={[at.x, 0, at.z]}>
    <mesh><boxGeometry args={[2.6, 0.2, 0.8]} /><Paint color="#c98f5b" /></mesh>
    {[-0.95, 0.95].map((x) => (
      <group key={x} position={[x, 0, -0.1]}>
        <mesh position={[0, 0.36, 0]}><boxGeometry args={[0.44, 0.52, 0.42]} /><Paint color="#fff4e0" /></mesh>
        <mesh position={[0, 0.72, 0]} rotation={[0, Math.PI / 4, 0]}><coneGeometry args={[0.4, 0.26, 4]} /><Paint color="#3f6fe0" /></mesh>
      </group>
    ))}
  </group>
)

const Buoy = ({ at }: { at: Point }) => (
  <group position={[at.x, 0, at.z]}>
    <mesh position={[0, 0.05, 0]}><cylinderGeometry args={[0.4, 0.46, 0.2, 12]} /><Paint color="#ffffff" /></mesh>
    <mesh position={[0, 0.4, 0]}><coneGeometry args={[0.32, 0.6, 12]} /><Paint color="#ff5a5f" /></mesh>
    <mesh position={[0, 0.78, 0]}><sphereGeometry args={[0.13, 12, 8]} /><Paint color="#ffd43b" /></mesh>
  </group>
)

export type Voyage = { id: string; route: string[]; color: string }
type SailingProps = { map: FerryMap; voyage: Voyage; shift: number; fromStart: boolean }

/** Segue la rotta un attracco alla volta. Se la rotta cambia, torna indietro fino al bivio e riparte da lì. */
function SailingBoat({ map, voyage, shift, fromStart }: SailingProps) {
  const { route, color } = voyage
  const group = useRef<Group>(null)
  const previous = useRef(fromStart ? route.slice(0, 1) : route)
  const waypoints = useRef<Point[]>([])
  const initial = useRef(dockOf(map, getStop(map, previous.current.at(-1)!)))

  useEffect(() => {
    const old = previous.current
    previous.current = route
    let common = 0
    while (common < old.length && common < route.length && old[common] === route[common]) common++
    const path = [...old.slice(Math.max(0, common - 1), -1).reverse(), ...route.slice(common)]
    waypoints.current.push(...path.map((id) => dockOf(map, getStop(map, id))))
  }, [map, route])

  useFrame(({ clock }, delta) => {
    const boat = group.current
    if (!boat) return
    boat.position.y = reducedMotion ? 0.05 : 0.05 + Math.sin(clock.elapsedTime * 2.5) * 0.03

    const queue = waypoints.current
    // Chi tocca in fretta non deve aspettare la barca: più tappe ha davanti, più corre.
    let step = reducedMotion ? Infinity : SPEED * (1 + queue.length * 0.35) * Math.min(delta, 0.1)
    while (queue.length > 0 && step > 0) {
      const dx = queue[0].x + shift - boat.position.x
      const dz = queue[0].z - boat.position.z
      const distance = Math.hypot(dx, dz)
      if (distance > 0.01) {
        const turn = Math.atan2(-dz, dx) - boat.rotation.y
        boat.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, delta * 12)
      }
      if (distance <= step) {
        boat.position.x += dx
        boat.position.z += dz
        step -= distance
        queue.shift()
      } else {
        boat.position.x += (dx / distance) * step
        boat.position.z += (dz / distance) * step
        step = 0
      }
    }
  })

  const { x, z } = initial.current
  return (
    <group ref={group} position={[x + shift, 0.05, z]} rotation={[0, Math.PI / 2, 0]} scale={0.4}>
      <Boat hull={color} />
    </group>
  )
}

type Props = { map: FerryMap; voyages: Voyage[]; zoom: number; fromStart: boolean; shiftOf: (index: number) => number }

export default function FerryScene({ map, voyages, zoom, fromStart, shiftOf }: Props) {
  return (
    <Canvas orthographic flat dpr={[1, 2]} camera={{ position: CAMERA_POSITION, zoom, near: 0.1, far: 80 }}>
      <CameraZoom zoom={zoom} />
      <ambientLight intensity={1.9} />
      <directionalLight position={[-4, 8, 5]} intensity={1.9} />
      {map.stops.map((stop) => {
        if (stop.id === map.start) return <Harbour key={stop.id} at={landOf(map, stop)} />
        if (stop.id === map.end) return <Buoy key={stop.id} at={landOf(map, stop)} />
        return <Island key={stop.id} map={map} stop={stop} />
      })}
      {voyages.map((voyage, i) => (
        <SailingBoat key={voyage.id} map={map} voyage={voyage} shift={shiftOf(i) / zoom} fromStart={fromStart} />
      ))}
    </Canvas>
  )
}
