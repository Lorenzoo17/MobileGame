import { addEffect, Canvas, useFrame, useThree } from '@react-three/fiber'
import { memo, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import {
  Color,
  CylinderGeometry,
  Euler,
  Matrix4,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Group,
  type InstancedMesh,
  type Mesh,
} from 'three'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { hookAt, POP_TICKS, START, targetOf, type Flight, type HookKind, type SwingData } from '../../../../shared/swing.ts'
import { calm } from '../../../lib/calm.ts'
import { Friend } from '../scene/Friend.tsx'
import { Pool, preload } from '../scene/models.tsx'
import { spotPaint, spotShape } from '../scene/Shadow.tsx'
import { quickStart } from '../scene/Toon.tsx'
import { chance, lookAt, LOOKS, ROPE, type Look } from './look.ts'

preload('friends', 'swing')

/*
 * Il tendone in 3D, visto di fianco. Un'unità è un metro: x è la strada fatta, y l'altezza, e quello che sta dietro
 * (z negativa) scorre più piano. Come in Strada libera, di ogni cosa ci sono poche copie, sempre le stesse: a ogni
 * fotogramma si mettono dove servono, e quello che è uscito dallo schermo non c'è più.
 */

/** Quello che la scena legge a ogni fotogramma. */
export type Film = {
  flight: Flight
  /** Dov'era allo scatto prima, e quanto del prossimo è già passato. */
  was: { x: number; y: number }
  part: number
  /** Di quanto è inclinato (leanOf), adesso e allo scatto prima. */
  lean: number
  leant: number
  /** Dove guarda la telecamera: si sposta a scatti come il volo, così i due vanno sempre insieme. */
  eye: { was: number; now: number; lead: number }
  /** Quanto più avanti di chi vola si guarda: dipende da quanto è largo lo schermo. */
  ahead: number
  /** Porta avanti il volo fino a questo fotogramma; lo chiama la scena, un attimo prima di disegnarsi. */
  advance: ((stamp: number) => void) | null
  /** I cerchi appena presi, con il momento. */
  lit: Map<number, number>
}
/** Dove cade sullo schermo un punto del tendone, in parti della larghezza e dell'altezza. */
export type Finder = (x: number, y: number) => [left: number, top: number]

// ---------------------------------------------------------------- La telecamera

const FOV = 30
const HALF = Math.tan((FOV * Math.PI) / 360)
/** Quanto si deve vedere almeno, in metri; e quanta terra c'è sotto, dove sta il pollice. */
const [LEAST_W, LEAST_H, UNDER] = [12.5, 19.5, 3.6]
/** Quanto guarda in basso. */
const DOWN = 0.11
/** Quello che si vede adesso: lo usano tutti per sapere cosa mettere in scena. */
type View = { x: number; left: number; right: number; top: number }

type Stage = { film: RefObject<Film>; view: RefObject<View> }
function Eye({ film, view, finder }: Stage & { finder: RefObject<Finder | null> }) {
  const camera = useThree((s) => s.camera)
  const { width, height } = useThree((s) => s.size)
  const fit = useRef({ wide: 13, high: 20, far: 40, under: UNDER })
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera) || !width || !height) return
    const aspect = width / height
    const high = Math.max(LEAST_H, LEAST_W / aspect)
    // Sui telefoni alti lo spazio in più si divide fra il tetto e la pista.
    fit.current = { wide: high * aspect, high, far: high / 2 / HALF, under: UNDER + (high - LEAST_H) * 0.38 }
    // Chi vola sta a un terzo dello schermo.
    film.current.ahead = Math.min(high * aspect * 0.2, 7)
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    finder.current = (x, y) => {
      const p = new Vector3(x, y, 0).project(camera)
      return [(p.x + 1) / 2, (1 - p.y) / 2]
    }
  }, [camera, width, height, finder, film])
  useFrame(() => {
    const { flight, eye, ahead, part } = film.current
    const { wide, high, far, under } = fit.current
    const x = flight.waiting ? flight.x + ahead : eye.was + (eye.now - eye.was) * part
    const middle = high / 2 - under
    camera.position.set(x, middle + Math.sin(DOWN) * far, Math.cos(DOWN) * far)
    camera.rotation.set(-DOWN, 0, 0)
    camera.updateMatrixWorld()
    // Le cose in fondo si vedono anche un po' oltre i bordi.
    const side = wide * 0.75
    view.current = { x, left: x - side, right: x + side, top: middle + high / 2 }
  }, -1)
  return null
}

// ---------------------------------------------------------------- Il tendone

const wallShape = new PlaneGeometry(120, 60)
const floorShape = new PlaneGeometry(120, 34).rotateX(-Math.PI / 2)
/** Strisce che si calcolano da sole: basta un rettangolo che segue la telecamera. */
const striped = (long: number, body: string) =>
  new ShaderMaterial({
    uniforms: { one: { value: new Color() }, two: { value: new Color() }, glow: { value: new Vector3() } },
    vertexShader: /* glsl */ `
      varying vec3 spot;
      void main() {
        vec4 here = modelMatrix * vec4(position, 1.0);
        spot = here.xyz;
        gl_Position = projectionMatrix * viewMatrix * here;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 one;
      uniform vec3 two;
      uniform vec3 glow;
      varying vec3 spot;
      void main() {
        float u = fract(spot.x / ${long.toFixed(1)});
        float w = fwidth(u);
        float line = smoothstep(0.5 - w, 0.5 + w, u) * (1.0 - smoothstep(1.0 - w, 1.0, u));
        vec3 paint = mix(one, two, line);
        ${body}
        gl_FragColor = vec4(paint, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
/** In alto è più scuro, e un faro largo segue chi vola. */
const WALL = `paint *= 1.0 - 0.42 * smoothstep(4.0, 26.0, spot.y);
        paint *= 1.0 + 0.5 * (1.0 - smoothstep(1.0, 8.5, distance(spot.xy, glow.xy)));`
const FLOOR = 'paint *= 1.0 - 0.3 * smoothstep(-6.0, -13.0, spot.z);'
const paintOf = new Map(LOOKS.map((look) => [look, Object.fromEntries(Object.entries(look).map(([k, v]) => [k, new Color(String(v))]))]))

const Tent = memo(function Tent({ film, view }: Stage) {
  const wall = useRef<Mesh>(null)
  const floor = useRef<Mesh>(null)
  const [wallPaint, floorPaint] = useMemo(() => [striped(5, WALL), striped(8, FLOOR)], [])
  useLayoutEffect(
    () => () => {
      wallPaint.dispose()
      floorPaint.dispose()
    },
    [wallPaint, floorPaint],
  )
  const first = useRef(true)
  useFrame((_, dt) => {
    const { x } = view.current
    const { flight } = film.current
    const colors = paintOf.get(lookAt(flight.x))! as Record<keyof Look, Color>
    // I colori passano da un tendone all'altro in un secondo.
    const ease = first.current ? 1 : Math.min(1, dt * 3)
    first.current = false
    ;(wallPaint.uniforms.one!.value as Color).lerp(colors.wall, ease)
    ;(wallPaint.uniforms.two!.value as Color).lerp(colors.wall2, ease)
    ;(floorPaint.uniforms.one!.value as Color).lerp(colors.floor, ease)
    ;(floorPaint.uniforms.two!.value as Color).lerp(colors.floor2, ease)
    ;(wallPaint.uniforms.glow!.value as Vector3).set(x + (flight.x - x) * 1.25, flight.y * 1.1 + 1, 0)
    wall.current?.position.set(x, 24, -13)
    floor.current?.position.set(x, 0, 4)
  })
  return (
    <>
      <mesh ref={wall} geometry={wallShape} material={wallPaint} frustumCulled={false} dispose={null} />
      <mesh ref={floor} geometry={floorShape} material={floorPaint} frustumCulled={false} dispose={null} />
    </>
  )
})

// ---------------------------------------------------------------- Tutto quello che c'è dentro

/** Quante copie al massimo si vedono insieme. */
const ROOM = {
  fisso: 7,
  mobile: 7,
  breve: 7,
  elastico: 7,
  cerchio: 4,
  fiamma: 48,
  trampolino: 4,
  pedana: 1,
  pubblico: 7,
  bordo: 12,
  festone: 8,
  festone2: 8,
  palo: 4,
  faro: 5,
  lampadine: 8,
}
type Thing = keyof typeof ROOM
const NAMES = Object.keys(ROOM) as Thing[]
const FLAMES = 12

const spot = new Vector3()
const facing = new Quaternion()
const angles = new Euler()
const big = new Vector3()
const place = new Matrix4()
const ringPlace = new Matrix4()
function put(pool: InstancedMesh | null | undefined, matrix: Matrix4) {
  if (pool && pool.count < pool.instanceMatrix.count) pool.setMatrixAt(pool.count++, matrix)
}
const at = (x: number, y: number, z: number, s: number, turn = 0, roll = 0, high = s) =>
  place.compose(spot.set(x, y, z), facing.setFromEuler(angles.set(0, turn, roll)), big.set(s, high, s))

const string = new CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0)
const up = new Vector3(0, 1, 0)
/** Una corda tesa fra due punti. */
function stretch(x0: number, y0: number, x1: number, y1: number, z: number, thick: number) {
  spot.set(x1 - x0, y1 - y0, 0)
  const long = spot.length()
  facing.setFromUnitVectors(up, spot.divideScalar(long || 1))
  return place.compose(spot.set(x0, y0, z), facing, big.set(thick, long, thick))
}

const Things = memo(function Things({ data, film, view }: Stage & { data: SwingData }) {
  const pools = useRef<Partial<Record<Thing, InstancedMesh | null>>>({})
  const strings = useRef<InstancedMesh>(null)
  const shades = useRef<InstancedMesh>(null)
  const mark = useRef<Group>(null)
  const reach = useRef<InstancedMesh>(null)
  const line = useMemo(() => new MeshBasicMaterial({ color: '#2a1f66' }), [])
  const dots = useMemo(() => new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75 }), [])
  const ring = useMemo(() => new RingGeometry(0.62, 0.78, 32), [])
  const dot = useMemo(() => new SphereGeometry(0.075, 8, 6), [])
  const drawn = useRef(0)
  useFrame(({ clock }) => {
    const { flight, was, part, lit } = film.current
    const { left, right, top, x: middle } = view.current
    const t = calm ? 0 : clock.elapsedTime
    const all = pools.current
    const every = [...NAMES.map((n) => all[n]), strings.current, shades.current, reach.current]
    for (const pool of every) if (pool) pool.count = 0
    const add = (name: Thing, x: number, y: number, z: number, s = 1, turn = 0, roll = 0) => {
      const unit = s * ((all[name]?.userData.unit as number | undefined) ?? 1)
      put(all[name], at(x, y, z, unit, turn, roll))
    }
    const shade = (x: number, z: number, w: number, d: number) =>
      put(shades.current, place.compose(spot.set(x, 0.03, z), facing.identity(), big.set(w, 1, d)))
    const now = flight.waiting ? 0 : flight.tick - 1 + part
    const roof = top + 4

    // Gli appigli, con la corda che li tiene al tetto. I palloncini stanno su da soli.
    data.hooks.forEach((hook, i) => {
      const [kind, hx, , dx = 0] = hook
      if (hx < left - 3 || hx > right + 3 || flight.popped.includes(i)) return
      const [x, y] = hookAt(hook, now)
      if (kind === 'breve') {
        const age = flight.hook === i ? (flight.tick - flight.since) / POP_TICKS : 0
        // Più passa il tempo, più si gonfia e trema.
        add(kind, x + Math.sin(t * 60) * 0.06 * age * age, y, 0, 1 + age * 0.35, 0, Math.sin(t * 1.6 + i) * 0.05)
        return
      }
      add(kind, x, y, 0, 1, kind === 'fisso' ? Math.sin(t * 1.4 + i) * 0.35 : 0)
      const head = { fisso: 1.4, mobile: 1.35, elastico: 1.2 }[kind]
      if (dx) {
        // Il binario su cui va avanti e indietro.
        put(strings.current, stretch(hx - dx - 0.7, y + head, hx + dx + 0.7, y + head, -0.05, 0.07))
        for (const s of [-1, 1]) put(strings.current, stretch(hx + s * (dx + 0.6), y + head, hx + s * (dx + 0.6), roof, -0.05, 0.035))
      } else put(strings.current, stretch(x, y + head, x, roof, -0.05, 0.045))
    })

    // I cerchi: girati di sbieco, così si vede che ci si passa in mezzo.
    data.hoops.forEach(([x, y], i) => {
      if (x < left - 3 || x > right + 3) return
      const since = lit.has(i) ? (performance.now() - lit.get(i)!) / 500 : -1
      const flare = since >= 0 ? Math.max(0, 1 - since) : 0
      const unit = (all.cerchio?.userData.unit as number | undefined) ?? 1
      ringPlace.compose(spot.set(x, y, 0), facing.setFromEuler(angles.set(0, 1.02, 0)), big.setScalar(1 + flare * 0.18))
      put(all.cerchio, place.copy(ringPlace).scale(big.setScalar(unit)))
      const fire = (all.fiamma?.userData.unit as number | undefined) ?? 1
      for (let n = 0; n < FLAMES; n++) {
        const a = (n / FLAMES) * Math.PI * 2
        const s = fire * (0.95 + Math.sin(t * 11 + n * 2.1 + i) * 0.18 + flare * 1.1)
        spot.set(Math.cos(a) * 1.68, Math.sin(a) * 1.68, 0)
        place.compose(
          spot,
          facing.setFromEuler(angles.set(0, 0, a - Math.PI / 2)),
          big.set(s, s * (1 + Math.sin(t * 17 + n * 1.3) * 0.2), s),
        )
        put(all.fiamma, place.premultiply(ringPlace))
      }
      shade(x, 0, 2.2, 1.2)
    })

    for (const x of data.pads) {
      if (x < left - 3 || x > right + 3) continue
      add('trampolino', x, 0, 0)
      shade(x + 0.15, 0, 4.8, 3.2)
    }
    if (START.x > left - 3) add('pedana', START.x, START.y - 0.5, -0.2)

    // Il pubblico, il bordo della pista, i pali e i festoni si ripetono.
    const row = (step: number, back: number, make: (x: number, n: number) => void) => {
      const wide = (right - left) * (1 + back)
      for (let n = Math.floor((middle - wide / 2) / step); n * step < middle + wide / 2 + step; n++) make(n * step, n)
    }
    row(7.4, 0.12, (x, n) => add('pubblico', x + chance(n) * 0.3, Math.abs(Math.sin(t * 3.2 + n * 1.9)) * 0.1, -9.5))
    row(4, 0.02, (x) => add('bordo', x, 0, -4.6))
    row(26, 0.08, (x) => {
      add('palo', x + 9, 0, -6.6)
      shade(x + 9.2, -6.4, 2.4, 1.6)
    })
    row(6, 0, (x, n) => add(n % 2 ? 'festone' : 'festone2', x, top + 0.35, -1.5))
    row(13, 0.05, (x) => add('faro', x + 4, top - 1.6, -4))
    row(6, 0.06, (x) => add('lampadine', x + 1.5, top - 3.4, -8))

    // L'appiglio che si prenderebbe adesso: un cerchio bianco, e i puntini che ci portano.
    const target = flight.over || flight.hook !== null ? null : targetOf(data, flight)
    if (mark.current) {
      mark.current.visible = target !== null
      if (target !== null) {
        const [x, y] = hookAt(data.hooks[target]!, now)
        mark.current.position.set(x, y, 0.45)
        mark.current.scale.setScalar(1.05 + Math.sin(t * 8) * 0.1)
        const [px, py] = [was.x + (flight.x - was.x) * part, was.y + (flight.y - was.y) * part]
        const far = Math.hypot(x - px, y - py)
        for (let d = 1; d < far - 0.8; d += 0.55) put(reach.current, at(px + ((x - px) * d) / far, py + ((y - py) * d) / far, 0.3, 1))
      }
    }
    // All'inizio passano tutti dalla scheda grafica, anche chi non si vede: così nessuno la fa fermare a metà volo.
    const warm = drawn.current++ < 3
    for (const pool of every) {
      if (!pool) continue
      pool.visible = warm || pool.count > 0
      pool.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <>
      {NAMES.map((name) => (
        <Pool
          key={name}
          ref={(it) => void (pools.current[name] = it)}
          pack="swing"
          name={name === 'festone2' ? 'festone' : name}
          tint={name === 'festone' ? '#ff8270' : name === 'festone2' ? '#fff4e0' : undefined}
          room={ROOM[name]}
        />
      ))}
      <instancedMesh ref={strings} args={[string, line, 40]} count={0} dispose={null} frustumCulled={false} />
      <instancedMesh ref={shades} args={[spotShape, spotPaint, 16]} count={0} dispose={null} frustumCulled={false} />
      <instancedMesh ref={reach} args={[dot, dots, 20]} count={0} frustumCulled={false} />
      <group ref={mark} visible={false}>
        <mesh geometry={ring}>
          <meshBasicMaterial color="#ffffff" transparent opacity={0.95} />
        </mesh>
      </group>
    </>
  )
})

// ---------------------------------------------------------------- Chi vola

const hand = new SphereGeometry(0.17, 12, 9)
type Rider = { color: string; shape: AvatarShape }
const Hero = memo(function Hero({ data, film, color, shape }: { data: SwingData; film: RefObject<Film> } & Rider) {
  const ref = useRef<Group>(null)
  const body = useRef<Group>(null)
  const rope = useRef<InstancedMesh>(null)
  const shade = useRef<Mesh>(null)
  const hands = useRef<(Mesh | null)[]>([])
  const look = useRef({ lean: 0, squash: 0 })
  const paints = useMemo(
    () =>
      Object.fromEntries(Object.entries(ROPE).map(([k, c]) => [k, new MeshBasicMaterial({ color: c })])) as Record<
        HookKind,
        MeshBasicMaterial
      >,
    [],
  )
  useFrame(({ clock }, dt) => {
    const { flight, was, part, lean, leant } = film.current
    if (!ref.current || !body.current || !rope.current || !shade.current) return
    const mine = look.current
    const [x, y] = [was.x + (flight.x - was.x) * part, was.y + (flight.y - was.y) * part]
    ref.current.position.set(x, y, 0)
    let off = (leant + (lean - leant) * part - mine.lean) % (Math.PI * 2)
    if (off > Math.PI) off -= Math.PI * 2
    if (off < -Math.PI) off += Math.PI * 2
    mine.lean += off * Math.min(1, dt * 22)
    body.current.rotation.z = flight.waiting ? 0 : mine.lean
    // Alla fine si schiaccia a terra; sulla pedana respira.
    mine.squash += ((flight.over && flight.y < 1 ? 1 : 0) - mine.squash) * Math.min(1, dt * 16)
    const breath = flight.waiting && !calm ? Math.sin(clock.elapsedTime * 4) * 0.03 : 0
    body.current.scale.set(1 + mine.squash * 0.25 - breath, 1 - mine.squash * 0.35 + breath, 1 + mine.squash * 0.2)

    const hook = flight.hook === null ? null : data.hooks[flight.hook]!
    rope.current.visible = hook !== null
    // Le mani: in alto sulla corda, o raccolte mentre si gira.
    hands.current.forEach((it, i) => {
      if (hook) it?.position.set(0, 0.78 + i * 0.2, 0.12)
      else it?.position.set(i ? 0.42 : -0.42, flight.waiting ? -0.05 : 0.38, 0.5)
    })
    if (hook) {
      const [hx, hy] = hookAt(hook, flight.tick - 1 + part)
      rope.current.material = paints[hook[0]]
      rope.current.setMatrixAt(0, stretch(0, 0, hx - x, hy - 0.34 - y, 0.02, hook[0] === 'elastico' ? 0.075 : 0.055))
      rope.current.instanceMatrix.needsUpdate = true
    }
    const thin = Math.max(0.35, 1 - y / 22)
    shade.current.position.set(0.1, 0.04 - y, 0)
    shade.current.scale.set(1.7 * thin, 1, 1.2 * thin)
  })
  return (
    <group ref={ref}>
      <mesh ref={shade} geometry={spotShape} material={spotPaint} dispose={null} />
      <instancedMesh ref={rope} args={[string, paints.fisso, 1]} visible={false} frustumCulled={false} dispose={null} />
      <group ref={body}>
        {/* Di tre quarti: guarda avanti, ma la faccia si vede. */}
        <group rotation={[0, -0.95, 0]}>
          <Friend size={0.7} color={color} shape={shape} up={0.06} />
        </group>
        {[0, 1].map((i) => (
          <mesh key={i} ref={(it) => void (hands.current[i] = it)} geometry={hand} dispose={null}>
            <meshBasicMaterial color={color} />
          </mesh>
        ))}
      </group>
    </group>
  )
})

/** A ogni fotogramma il volo va avanti subito prima del disegno: quello che si vede non è mai indietro di un giro. */
function Motor({ film }: { film: RefObject<Film> }) {
  useLayoutEffect(() => addEffect((stamp) => film.current.advance?.(stamp)), [film])
  return null
}

/** Avvisa quando la scena si è disegnata per la prima volta. */
function Ready({ onReady }: { onReady: () => void }) {
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current === 2) onReady()
  })
  return null
}

type Props = { data: SwingData; film: RefObject<Film>; finder: RefObject<Finder | null>; onReady: () => void } & Rider

export default memo(function TentScene({ data, film, finder, onReady, color, shape }: Props) {
  const view = useRef<View>({ x: 0, left: -10, right: 10, top: 20 })
  return (
    <Canvas flat dpr={[1, 2]} onCreated={quickStart} camera={{ fov: FOV, near: 5, far: 200, position: [0, 10, 40] }}>
      <Motor film={film} />
      <Eye film={film} view={view} finder={finder} />
      <Tent film={film} view={view} />
      <Things data={data} film={film} view={view} />
      <Hero data={data} film={film} color={color} shape={shape} />
      <Ready onReady={onReady} />
    </Canvas>
  )
})
