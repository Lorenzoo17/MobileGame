import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { OrthographicCamera, type Group } from 'three'
import { getStop, type FerryMap, type FerryStop } from '../../../../shared/ferry.ts'
import { Model, preload } from '../scene/models.tsx'
import { quickStart } from '../scene/Toon.tsx'
import { Foam } from '../scene/Water.tsx'
import { CAMERA_POSITION, dockOf, landOf, type Point } from './layout.ts'

preload('boat')
preload('ferry')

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

/** Le tre isole, a turno. */
const ISLANDS = ['palm', 'house', 'pine']

/** Quanto è largo sull'acqua ciò che sta alla fermata: la schiuma gli gira attorno. */
const SHORES = { island: { size: [0.6, 0.6], round: 0.6 }, harbour: { size: [1.33, 0.46], round: 0.08 }, buoy: { size: [0.46, 0.46], round: 0.46 } } as const

function Place({ map, stop }: { map: FerryMap; stop: FerryStop }) {
  const { x, z } = landOf(map, stop)
  const kind = stop.id === map.start ? 'harbour' : stop.id === map.end ? 'buoy' : 'island'
  const name = kind === 'island' ? ISLANDS[map.stops.indexOf(stop) % ISLANDS.length]! : kind
  return (
    <group position={[x, 0, z]}>
      <Foam {...SHORES[kind]} seed={x * 3 + z} />
      <Model pack="ferry" name={name} />
    </group>
  )
}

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
      <Foam size={[1.12, 0.5]} round={0.5} reach={0.34} />
      <Model pack="boat" name="boat" tint={color} />
    </group>
  )
}

type Props = { map: FerryMap; voyages: Voyage[]; zoom: number; fromStart: boolean; shiftOf: (index: number) => number }

export default function FerryScene({ map, voyages, zoom, fromStart, shiftOf }: Props) {
  return (
    <Canvas orthographic flat dpr={[1, 2]} onCreated={quickStart} camera={{ position: CAMERA_POSITION, zoom, near: 0.1, far: 80 }}>
      <CameraZoom zoom={zoom} />
      {map.stops.map((stop) => (
        <Place key={stop.id} map={map} stop={stop} />
      ))}
      {voyages.map((voyage, i) => (
        <SailingBoat key={voyage.id} map={map} voyage={voyage} shift={shiftOf(i) / zoom} fromStart={fromStart} />
      ))}
    </Canvas>
  )
}
