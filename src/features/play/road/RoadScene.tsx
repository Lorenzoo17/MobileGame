import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { memo, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import {
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Euler,
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type Group,
  type InstancedMesh,
  type Mesh,
} from 'three'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { aheadOf, firstFrom, KINDS, sideOf, speedAt, TAXI, VIEW, type Lane, type RoadData, type Trip } from '../../../../shared/road.ts'
import { Friend } from '../scene/Friend.tsx'
import { Model, Pool, preload, type Pack } from '../scene/models.tsx'
import { Shadow, spotPaint, spotShape } from '../scene/Shadow.tsx'
import { quickStart } from '../scene/Toon.tsx'
import { chance, LOOK_LONG, lookAt, LOOKS, ROAD, SEA } from './look.ts'

preload('friends', 'roadside')

/*
 * La strada in 3D, vista da dietro la macchina e un po' dall'alto. Un'unità è un metro. La macchina resta sempre a z = 0
 * e il mondo le viene incontro: quello che è avanti di 10 metri sta a z = -10.
 *
 * Nella scena c'è sempre lo stesso numero di oggetti: ogni tipo ha le sue poche copie (Pool), e a ogni fotogramma si
 * riusano per quello che si vede in quel momento. Quello che è passato dietro non c'è più, e la memoria non cresce.
 */

/** I due scatti fra cui ci si trova, e quanto del prossimo è già passato. Dopo lo schianto, da quanti ms. */
export type Film = { before: Trip; after: Trip; part: number; crashed: number | null; chosen: Lane | null }
/** In che corsia cade un punto dello schermo; now è quella dove il dito sta già. */
export type Aim = (clientX: number, clientY: number, now: Lane | null) => Lane

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const LANE = 2.6
/** Da che parte sta una corsia, in metri dal centro. */
const across = (x: number) => (x - 1) * LANE
const EDGE = LANE * 1.5 + 0.12
const KERB = 0.42

/** Fin dove si vedono le cose ferme, e quando quelle passate escono dallo schermo. */
const FAR = 230
const GONE = -11

// ---------------------------------------------------------------- La telecamera

const FOV = 50
const HALF = Math.tan((FOV * Math.PI) / 360)
/** Quanto guarda in basso, e quanto più in basso sta la macchina: l'orizzonte e la macchina sono sempre alla stessa altezza. */
const PITCH = (17 * Math.PI) / 180
const DROP = (14 * Math.PI) / 180
/** L'orizzonte, dall'alto dello schermo. Il cielo è disegnato dietro alla scena e finisce lì. */
export const HORIZON = (1 - Math.tan(PITCH) / HALF) / 2

/** Mette la camera dove la strada, all'altezza della macchina, riempie proprio tutto lo schermo. */
function Eye({ aim }: { aim: RefObject<Aim | null> }) {
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const { width, height } = useThree((s) => s.size)
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera) || !width || !height) return
    const aspect = width / height
    const depth = Math.max(13, (EDGE + KERB * 0.6) / (HALF * aspect))
    const long = depth / Math.cos(DROP)
    const [high, back] = [Math.sin(PITCH + DROP) * long, Math.cos(PITCH + DROP) * long]
    camera.aspect = aspect
    camera.position.set(0, high, back)
    camera.rotation.set(-PITCH, 0, 0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()

    aim.current = (clientX, clientY, now) => {
      const box = gl.domElement.getBoundingClientRect()
      const right = ((clientX - box.left) / box.width) * 2 - 1
      const down = ((clientY - box.top) / box.height) * 2 - 1
      // Dove il dito tocca la strada; troppo in alto o troppo in basso valgono le corsie più vicine alla macchina.
      const angle = PITCH + Math.atan(down * HALF)
      const ahead = angle > 0.05 ? high / Math.tan(angle) - back : 99
      const z = Math.max(-4, Math.min(18, ahead)) + back
      const x = (right * HALF * aspect * (z * Math.cos(PITCH) + high * Math.sin(PITCH))) / LANE + 1
      // Chi trascina e trema sul confine non cambia corsia di continuo.
      if (now !== null && Math.abs(x - now) < 0.58) return now
      return Math.max(0, Math.min(2, Math.round(x))) as Lane
    }
  }, [camera, gl, width, height, aim])
  return null
}

// ---------------------------------------------------------------- La terra

/** Terra e strada sono piatte: si dipingono una sopra all'altra, in ordine, senza guardare la profondità. */
const PAINT = new MeshBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, side: DoubleSide })
type Patch = [x0: number, x1: number, from: number, to: number, color: string]
/** Un tappeto di rettangoli colorati: da x0 a x1, da `from` a `to` metri più avanti. */
function carpet(patches: Patch[]) {
  const spots = new Float32Array(patches.length * 12)
  const colors = new Float32Array(patches.length * 12)
  const index: number[] = []
  const paint = new Color()
  patches.forEach(([x0, x1, from, to, color], i) => {
    spots.set([x0, 0, -from, x1, 0, -from, x1, 0, -to, x0, 0, -to], i * 12)
    paint.set(color)
    for (let k = 0; k < 4; k++) paint.toArray(colors, i * 12 + k * 3)
    index.push(...[0, 1, 2, 0, 2, 3].map((k) => i * 4 + k))
  })
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(spots, 3))
  geometry.setAttribute('color', new BufferAttribute(colors, 3))
  geometry.setIndex(index)
  return geometry
}
const HORIZON_FAR = 6_000
const WIDE = 5_000
const every = (step: number, long: number, to: number, make: (at: number) => Patch[]) =>
  Array.from({ length: Math.ceil((to + 24) / step) }, (_, i) => i * step - 24).flatMap((at) => (long ? make(at) : []))

/** La terra di ogni paesaggio, lunga quanto il suo tratto; sotto a quella dopo continua fino all'orizzonte. */
const LANDS = LOOKS.map(({ name, ground, band }) =>
  carpet([
    [-WIDE, WIDE, 0, HORIZON_FAR, ground],
    ...Array.from({ length: Math.floor(LOOK_LONG / 16) }, (_, i): Patch => [-300, 300, i * 16 + 2, i * 16 + 10, band]),
    ...(name === 'mare'
      ? ([
          // Il mare arriva fino all'orizzonte: la terra che viene dopo gli si stende sopra.
          [-15, -EDGE - 1.1, 0, HORIZON_FAR, SEA.sand],
          [-WIDE, -15, 0, HORIZON_FAR, SEA.foam],
          [-WIDE, -15.7, 0, HORIZON_FAR, SEA.water],
        ] satisfies Patch[])
      : []),
  ]),
)
/** L'asfalto si ripete uguale ogni 48 metri: basta farlo scorrere di quel tanto e ricominciare. */
const LAP = 48
const STREET = carpet([
  [-EDGE - KERB, EDGE + KERB, -24, HORIZON_FAR, ROAD.kerb],
  ...every(6, 3, FAR + LAP, (at) => [
    [-EDGE - KERB, -EDGE, at, at + 3, ROAD.kerbRed],
    [EDGE, EDGE + KERB, at, at + 3, ROAD.kerbRed],
  ]),
  [-EDGE, EDGE, -24, HORIZON_FAR, ROAD.asphalt],
  ...every(16, 8, FAR + LAP, (at) => [[-EDGE, EDGE, at, at + 8, ROAD.band]]),
  ...every(8, 4, FAR + LAP, (at) => [-LANE / 2, LANE / 2].map((x): Patch => [x - 0.09, x + 0.09, at, at + 4, ROAD.line])),
])
/** Il traguardo dipinto a terra ogni tot metri: due file di quadretti. */
const CHECKS = carpet(
  Array.from({ length: 24 }, (_, i): Patch => {
    const wide = (EDGE * 2) / 12
    const [col, row] = [i % 12, Math.floor(i / 12)]
    return [col * wide - EDGE, (col + 1) * wide - EDGE, row * 0.65, (row + 1) * 0.65, (col + row) % 2 ? '#ffffff' : '#1d1445']
  }),
)

/** La scritta dei metri sull'asfalto: una tela sola, ridipinta a ogni traguardo. */
function useMilestone() {
  return useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 128
    const pen = canvas.getContext('2d')!
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    let shown = 0
    const write = (metres: number) => {
      if (metres === shown) return
      shown = metres
      pen.clearRect(0, 0, 512, 128)
      pen.font = `900 116px ${getComputedStyle(document.body).fontFamily}`
      pen.textAlign = 'center'
      pen.textBaseline = 'middle'
      pen.fillStyle = '#ffd43b'
      pen.fillText(`${metres.toLocaleString('it-IT')} m`, 256, 70)
      texture.needsUpdate = true
    }
    return { texture, write }
  }, [])
}

/** La terra del prossimo paesaggio esce piano dall'orizzonte, invece di restare in fondo come una striscia. */
const unroll = (ahead: number) => (ahead < 150 ? ahead : ahead + ((ahead - 150) / 7) ** 3)

type Stage = { film: RefObject<Film>; every: number }
const placeNow = ({ before, after, part }: Film) => before.y + (after.y - before.y) * part

const Ground = memo(function Ground({ film, every: mark }: Stage) {
  const lands = useRef<(Mesh | null)[]>([])
  const street = useRef<Mesh>(null)
  const finish = useRef<Group>(null)
  const { texture, write } = useMilestone()
  useLayoutEffect(() => () => texture.dispose(), [texture])
  useFrame(() => {
    const y = placeNow(film.current)
    const n = Math.max(0, Math.floor((y + GONE - 2) / LOOK_LONG))
    lands.current.forEach((land, i) => {
      if (!land) return
      const which = [n, n + 1].findIndex((k) => k % LOOKS.length === i)
      land.visible = which >= 0
      // Quello dopo sta sopra. Il primo di tutti comincia un po' prima della partenza: si vede anche dietro alla macchina.
      const start = (n + which) * LOOK_LONG - (n + which ? 0 : 24) - y
      land.position.z = which ? -unroll(start) : -start
      land.renderOrder = -20 + which
    })
    if (street.current) street.current.position.z = y % LAP
    const next = Math.max(1, Math.ceil((y + GONE) / mark)) * mark
    if (finish.current) {
      finish.current.visible = next - y < FAR
      finish.current.position.z = y - next
      if (next - y < FAR) write(next)
    }
  })
  return (
    <>
      {LANDS.map((land, i) => (
        <mesh
          key={LOOKS[i]!.name}
          ref={(it) => void (lands.current[i] = it)}
          geometry={land}
          material={PAINT}
          frustumCulled={false}
          dispose={null}
        />
      ))}
      <mesh ref={street} geometry={STREET} material={PAINT} renderOrder={-10} frustumCulled={false} dispose={null} />
      <group ref={finish}>
        <mesh geometry={CHECKS} material={PAINT} renderOrder={-9} dispose={null} />
        <mesh position={[0, 0, -5.8]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-8}>
          {/* Allungata, come le scritte vere sulla strada: di sbieco si legge giusta. */}
          <planeGeometry args={[7, 7.4]} />
          <meshBasicMaterial map={texture} transparent depthWrite={false} />
        </mesh>
      </group>
    </>
  )
})

/** La corsia sotto al dito, che si illumina. */
function Chosen({ film }: Pick<Stage, 'film'>) {
  const ref = useRef<Mesh>(null)
  useFrame(() => {
    const { chosen } = film.current
    if (!ref.current) return
    ref.current.visible = chosen !== null
    if (chosen !== null) ref.current.position.x = across(chosen)
  })
  return (
    <mesh ref={ref} visible={false} position={[0, 0.01, -FAR / 2 + 12]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={-7}>
      <planeGeometry args={[LANE - 0.2, FAR]} />
      <meshBasicMaterial color="#ffffff" transparent opacity={0.14} depthWrite={false} />
    </mesh>
  )
}

// ---------------------------------------------------------------- Ostacoli e contorno

const PACK: Pack = 'roadside'
/** Quante copie al massimo si vedono insieme, per ogni modello, e quanto è larga e lunga la sua ombra. */
const THINGS: Record<string, { room: number; shade?: [w: number, d: number]; model?: string; tint?: string }> = {
  coni: { room: 24, shade: [2.5, 1.3] },
  transenna: { room: 24, shade: [2.5, 1.2] },
  gomme: { room: 24, shade: [2.4, 1.4] },
  furgone: { room: 12, shade: [2.7, 5.4] },
  taxi: { room: 8, shade: [2.5, 4.4] },
  pallone: { room: 12, shade: [2, 2] },
  arrow: { room: 8 },
  palma: { room: 64, shade: [3, 2.4] },
  ombrellone: { room: 40, shade: [3.6, 3] },
  albero: { room: 48, shade: [3.2, 2.8] },
  fieno: { room: 32, shade: [2.4, 2.2] },
  girasole: { room: 64, shade: [1.3, 1] },
  tendone: { room: 40, shade: [5.6, 5], tint: '#ff8270' },
  tendina: { room: 40, shade: [5.6, 5], model: 'tendone', tint: '#5f8df0' },
  lampione: { room: 48, shade: [1.1, 0.9] },
  ruota: { room: 80 },
  barca: { room: 6 },
}
const NAMES = Object.keys(THINGS)
/** Le ruote di chi le ha: quanto distano dal centro, di lato e in lungo, e quanto sono grandi rispetto al modello. */
const WHEELS: Record<string, [side: number, along: number, size: number]> = {
  car: [0.88, 1.05, 1],
  taxi: [0.88, 1.1, 1],
  furgone: [0.94, 1.45, 1.1],
}
const WHEEL_R = 0.42
const CORNERS = [-1, 1].flatMap((i) => [-1, 1].map((j) => [i, j] as const))
/** Quanto girano al secondo, in radianti. Meno del vero: a velocità piena l'occhio le vedrebbe ferme o girare al contrario. */
const rollAt = (speed: number) => 9 + speed * 0.2
/** Ogni quanti metri c'è una barca, dove c'è il mare. */
const BOAT_EVERY = 62
const SHADES = 260
/** Ogni quanti metri, ai lati, c'è posto per qualcosa. */
const SIDE_EVERY = 11
/** Ogni quanti metri il pallone tocca terra. */
const HOP = 9

const spot = new Vector3()
const facing = new Quaternion()
const angles = new Euler()
/** Prima rotola, poi sterza. */
const wheelAngles = new Euler(0, 0, 0, 'YXZ')
const big = new Vector3()
const place = new Matrix4()
/** Aggiunge una copia; se sono già tutte in scena, quella in più non si vede. */
function put(pool: InstancedMesh | null | undefined, x: number, y: number, z: number, w: number, h: number, d: number, turn = 0, roll = 0) {
  if (!pool || pool.count >= pool.instanceMatrix.count) return
  place.compose(spot.set(x, y, z), facing.setFromEuler(angles.set(roll, turn, 0)), big.set(w, h, d))
  pool.setMatrixAt(pool.count++, place)
}

const Things = memo(function Things({ data, film }: { data: RoadData; film: RefObject<Film> }) {
  const pools = useRef<Record<string, InstancedMesh | null>>({})
  const shades = useRef<InstancedMesh>(null)
  const rolled = useRef(0)
  useFrame(({ clock }, dt) => {
    const all = pools.current
    const y = placeNow(film.current)
    for (const name of NAMES) if (all[name]) all[name].count = 0
    if (shades.current) shades.current.count = 0

    /** view: fin dove si vede; in fondo spunta crescendo. */
    const add = (name: string, x: number, ahead: number, { view = FAR, up = 0, size = 1, turn = 0, roll = 0 } = {}) => {
      const s = size * Math.min(1, (view - ahead) / 28)
      if (ahead < GONE || s <= 0) return
      const pool = all[name]
      const unit = s * ((pool?.userData.unit as number | undefined) ?? 1)
      put(pool, x, up * s, -ahead, unit, unit, unit, turn, roll)
      const shade = THINGS[name]!.shade
      const thin = s * (1 - Math.min(0.5, up * 0.12))
      if (shade) put(shades.current, x + 0.15, 0.02, -ahead + 0.05, shade[0] * thin, 1, shade[1] * thin)
    }

    const { obstacles, pace } = data
    // Furgoni e taxi vanno più piano di chi gioca: anche le loro ruote.
    if (film.current.crashed === null) rolled.current -= rollAt(speedAt(pace, y)) * 0.5 * dt
    const addWheels = (kind: string, x: number, ahead: number, turn: number) => {
      const s = Math.min(1, (VIEW - ahead) / 28)
      const pool = all.ruota
      if (!pool || ahead < GONE || s <= 0) return
      const [side, along, size] = WHEELS[kind]!
      const unit = s * size * (pool.userData.unit as number)
      for (const [i, j] of CORNERS) {
        if (pool.count >= pool.instanceMatrix.count) return
        const [dx, dz] = [i * side * s, j * along * s]
        spot.set(x + dx * Math.cos(turn) + dz * Math.sin(turn), WHEEL_R * size * s, -ahead - dx * Math.sin(turn) + dz * Math.cos(turn))
        // Quelle davanti sterzano un po' di più.
        facing.setFromEuler(wheelAngles.set(rolled.current, turn * (j < 0 ? 2 : 1), 0))
        pool.setMatrixAt(pool.count++, place.compose(spot, facing, big.setScalar(unit)))
      }
    }
    for (let i = firstFrom(obstacles, y - 16); i < obstacles.length && obstacles[i]![2] < y + FAR; i++) {
      const obstacle = obstacles[i]!
      const [kind, lane, meet, from] = obstacle
      const ahead = aheadOf(obstacle, y)
      const x = across(sideOf(obstacle, y, pace))
      if (KINDS[kind].closing === 1) add(kind, x, ahead)
      else if (kind === 'pallone') {
        const t = ahead / HOP - Math.floor(ahead / HOP)
        add(kind, x, ahead, { view: VIEW, up: 0.95 + (calm ? 0 : 4 * t * (1 - t) * 1.5), roll: -ahead / 0.95 / 2 })
      } else {
        const left = (meet - y) / speedAt(pace, y)
        const steer = from === undefined || left > TAXI.go || left < TAXI.done ? 0 : (from - lane) * 0.2
        add(kind, x, ahead, { view: VIEW, turn: steer })
        addWheels(kind, x, ahead, steer)
        // La freccia lampeggia sopra al taxi; da lontano è più grande, se no non si vede.
        if (from !== undefined && left < TAXI.arrow && left > TAXI.done)
          add('arrow', x, ahead, {
            view: VIEW,
            up: 3.1,
            size: Math.max(1, (ahead + 18) / 46) * (Math.floor(left * 5) % 2 ? 0.8 : 1),
            turn: lane < from ? Math.PI : 0,
          })
      }
    }

    for (let i = Math.floor((y + GONE) / SIDE_EVERY); i * SIDE_EVERY < y + FAR; i++) {
      const { name, kinds } = lookAt(i * SIDE_EVERY)
      for (const side of [0, 1] as const)
        for (const row of [0, 1]) {
          // Oltre la spiaggia c'è il mare.
          if (row && !side && name === 'mare') continue
          const n = i * 4 + side * 2 + row
          if (chance(n) < 0.24) continue
          const pick = kinds[side][Math.floor(chance(n + 0.3) * kinds[side].length)]!
          const thing = pick === 'tendone' && chance(n + 0.7) < 0.5 ? 'tendina' : pick
          const wide = THINGS[thing]!.shade![0] / 2
          const away = EDGE + 1.3 + wide + row * 9 + chance(n + 0.6) * (row ? 9 : name === 'mare' && !side ? 4 : 2.5)
          add(thing, side ? away : -away, i * SIDE_EVERY + chance(n + 0.9) * 5 - y, {
            turn: pick === 'tendone' ? 0 : (chance(n + 0.45) - 0.5) * 2.4,
            size: 0.9 + chance(n + 0.15) * 0.25,
          })
        }
    }

    for (let i = Math.floor((y + GONE) / BOAT_EVERY); i * BOAT_EVERY < y + FAR; i++) {
      const at = i * BOAT_EVERY + 30 + chance(i + 0.21) * 30
      if (at < 0 || lookAt(at).name !== 'mare' || lookAt(at + 20).name !== 'mare') continue
      const sway = calm ? 0 : Math.sin(clock.elapsedTime * 1.3 + i)
      add('barca', -23 - chance(i + 0.77) * 13, at - y, { up: sway * 0.12, roll: 0, turn: (i % 2 ? Math.PI : 0) + sway * 0.06 })
    }

    for (const pool of [...NAMES.map((name) => all[name]), shades.current]) {
      if (!pool) continue
      pool.visible = pool.count > 0
      pool.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <>
      {NAMES.map((name) => (
        <Pool
          key={name}
          ref={(it) => void (pools.current[name] = it)}
          pack={PACK}
          name={THINGS[name]!.model ?? name}
          tint={THINGS[name]!.tint}
          room={THINGS[name]!.room}
        />
      ))}
      <instancedMesh ref={shades} args={[spotShape, spotPaint, SHADES]} count={0} dispose={null} frustumCulled={false} />
    </>
  )
})

// ---------------------------------------------------------------- La macchina

type Rider = { color: string; shape: AvatarShape }
const Car = memo(function Car({ film, color, shape }: { film: RefObject<Film> } & Rider) {
  const ref = useRef<Group>(null)
  const body = useRef<Group>(null)
  const bang = useRef<Group>(null)
  const wheels = useRef<(Group | null)[]>([])
  const rolled = useRef(0)
  /** Quanto è girata, che insegue la sterzata con dolcezza. */
  const turn = useRef(0)
  useFrame(({ clock }, dt) => {
    const { before, after, part, crashed } = film.current
    if (!ref.current || !body.current || !bang.current) return
    const x = before.x + (after.x - before.x) * part
    ref.current.position.x = across(x)
    const want = crashed === null ? Math.max(-1, Math.min(1, (x - after.lane) * 1.8)) : 0
    turn.current += (want - turn.current) * Math.min(1, dt * 22)
    if (crashed === null) rolled.current -= rollAt((after.y - before.y) * 60) * Math.min(dt, 0.05)
    wheels.current.forEach((it, i) => it?.rotation.set(rolled.current, CORNERS[i]![1] < 0 ? turn.current * 0.35 : 0, 0, 'YXZ'))
    const t = crashed === null ? 0 : Math.min(1, crashed / 650)
    const gone = 1 - (1 - t) * (1 - t)
    // Lo schianto: un salto all'indietro e una mezza giravolta, così si vede la faccia di chi guidava.
    body.current.position.set(
      0,
      calm ? 0 : Math.sin(t * Math.PI) * 1.5 + (crashed === null ? Math.sin(clock.elapsedTime * 22) * 0.02 : 0),
      gone * 1.1,
    )
    body.current.rotation.set(
      0,
      turn.current * 0.3 + (calm ? 0 : gone * 2.65),
      turn.current * 0.07 + (calm ? 0 : Math.sin(t * Math.PI) * 0.3),
    )
    bang.current.visible = crashed !== null && crashed < 900
    if (crashed !== null)
      bang.current.scale.setScalar(Math.max(0.01, Math.min(1, crashed / 110) * Math.min(1, (900 - crashed) / 200)) * 1.15)
  })
  return (
    <group ref={ref}>
      <group position={[0.12, 0.02, 0.05]}>
        <Shadow w={2.6} d={4.3} />
      </group>
      <group ref={body}>
        <Model pack={PACK} name="car" tint={color} />
        {CORNERS.map(([i, j], n) => (
          <group key={n} ref={(it) => void (wheels.current[n] = it)} position={[i * WHEELS.car![0], WHEEL_R, j * WHEELS.car![1]]}>
            <Model pack={PACK} name="ruota" />
          </group>
        ))}
        <group rotation={[0, Math.PI / 2, 0]}>
          <Friend at={[-0.42, 1.72, 0]} size={0.72} color={color} shape={shape} up={0.1} />
        </group>
      </group>
      <group ref={bang} visible={false} position={[0, 2.5, -1.6]} rotation={[-PITCH, 0, 0]}>
        <Model pack={PACK} name="bang" />
      </group>
    </group>
  )
})

/** Avvisa quando la strada si è disegnata per la prima volta. */
function Ready({ onReady }: { onReady: () => void }) {
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current === 2) onReady()
  })
  return null
}

type Props = { data: RoadData; film: RefObject<Film>; aim: RefObject<Aim | null>; mark: number; onReady: () => void } & Rider

export default memo(function RoadScene({ data, film, aim, mark, onReady, color, shape }: Props) {
  return (
    <Canvas flat dpr={[1, 2]} onCreated={quickStart} camera={{ fov: FOV, near: 1, far: HORIZON_FAR + 100, position: [0, 10, 16] }}>
      <Eye aim={aim} />
      <Ground film={film} every={mark} />
      <Chosen film={film} />
      <Things data={data} film={film} />
      <Car film={film} color={color} shape={shape} />
      <Ready onReady={onReady} />
    </Canvas>
  )
})
