import { Canvas, useFrame, useThree } from '@react-three/fiber'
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
  ShaderMaterial,
  SphereGeometry,
  Vector3,
  type Group,
  type InstancedMesh,
  type Mesh,
} from 'three'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { LOAD_KINDS, swayAt, TOWER, type BalanceData, type LoadKind, type Rope, type World } from '../../../../shared/balance.ts'
import { Friend } from '../scene/Friend.tsx'
import { Model, Pool, preload } from '../scene/models.tsx'
import { spotPaint, spotShape } from '../scene/Shadow.tsx'
import { quickStart } from '../scene/Toon.tsx'
import { loadsNear, lookOf, LOOKS, nearRope, windSoon, type Look } from './look.ts'

preload('friends', 'tightrope')

/*
 * La corda in 3D, sopra il luna park. Un'unità è un metro: si cammina verso +x, la corda sta a y = 0 e la terra molto più
 * in basso. Si guarda da davanti e di lato: chi cammina viene verso di noi, così si vede la faccia, e l'asta (lungo z)
 * va da sinistra a destra dello schermo. Pendere a destra vuol dire andare verso z negativa.
 * Le cose del luna park sono poche copie che si rimettono dove servono a ogni fotogramma.
 */

/** Quello che la scena legge a ogni fotogramma. */
export type Film = {
  w: World
  /** Com'era allo scatto prima, e quanto del prossimo è già passato. */
  was: { x: number; lean: number }
  part: number
  /** Quando è caduto (performance.now()). */
  fell: number | null
}

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const chance = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}
const smooth = (t: number) => {
  const k = Math.max(0, Math.min(1, t))
  return k * k * (3 - 2 * k)
}

// ---------------------------------------------------------------- La telecamera

const FOV = 30
const HALF = Math.tan((FOV * Math.PI) / 360)
/** Quanto si deve vedere almeno, in metri, intorno a chi cammina. */
const [LEAST_W, LEAST_H] = [5.7, 9.2]
/** Quanto si guarda di lato, e quanto in basso. */
const [SIDE, DOWN] = [0.9, 0.2]
/** Verso destra dello schermo, e verso il fondo: sul piano della terra (x, z). */
const RIGHT = { x: Math.cos(SIDE), z: -Math.sin(SIDE) }
const AWAY = { x: -Math.sin(SIDE), z: -Math.cos(SIDE) }
/** Quanto è alta la corda da terra. */
const HIGH = 13

type Stage = { data: BalanceData; film: RefObject<Film>; eye: RefObject<Vector3> }
function Eye({ film, eye }: Omit<Stage, 'data'>) {
  const camera = useThree((s) => s.camera)
  const { width, height } = useThree((s) => s.size)
  const far = useRef(18)
  useLayoutEffect(() => {
    if (!(camera instanceof PerspectiveCamera) || !width || !height) return
    const aspect = width / height
    far.current = Math.max(LEAST_H, LEAST_W / aspect) / 2 / HALF
    camera.aspect = aspect
    camera.updateProjectionMatrix()
    camera.rotation.set(-DOWN, SIDE, 0, 'YXZ')
  }, [camera, width, height])
  useFrame(() => {
    const { w, was, part } = film.current
    const x = was.x + (w.x - was.x) * part
    const flat = Math.cos(DOWN) * far.current
    camera.position.set(x + 0.15 - AWAY.x * flat, 0.15 + Math.sin(DOWN) * far.current, -AWAY.z * flat)
    camera.updateMatrixWorld()
    eye.current.copy(camera.position)
  }, -1)
  return null
}

// ---------------------------------------------------------------- La terra

/** Il prato è diviso in quadrati, con i vialetti in mezzo: in ogni quadrato c'è qualcosa. */
const [CELL, PATH] = [15, 2.6]
const [NEAR, FAR] = [26, 150]
const landShape = new PlaneGeometry(420, 420).rotateX(-Math.PI / 2)
/** Il cielo: chiaro all'orizzonte, dove il prato sfuma, e più pieno in alto. */
const skyShape = new PlaneGeometry(700, 300)
const makeSky = () =>
  new ShaderMaterial({
    uniforms: { far: { value: new Color() }, sky: { value: new Color() } },
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying float high;
      void main() {
        vec4 here = modelMatrix * vec4(position, 1.0);
        high = here.y;
        gl_Position = projectionMatrix * viewMatrix * here;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 far;
      uniform vec3 sky;
      varying float high;
      void main() {
        gl_FragColor = vec4(mix(far, sky, smoothstep(4.0, 26.0, high)), 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
const makeLand = () =>
  new ShaderMaterial({
    uniforms: Object.fromEntries(
      ['far', 'grass', 'grass2', 'path', 'eye'].map((k) => [k, { value: k === 'eye' ? new Vector3() : new Color() }]),
    ),
    vertexShader: /* glsl */ `
      varying vec3 spot;
      void main() {
        vec4 here = modelMatrix * vec4(position, 1.0);
        spot = here.xyz;
        gl_Position = projectionMatrix * viewMatrix * here;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 far;
      uniform vec3 grass;
      uniform vec3 grass2;
      uniform vec3 path;
      uniform vec3 eye;
      varying vec3 spot;
      void main() {
        vec2 cell = spot.xz / ${CELL.toFixed(1)};
        vec2 which = floor(cell);
        vec2 edge = (0.5 - abs(fract(cell) - 0.5)) * ${CELL.toFixed(1)};
        vec2 w = fwidth(cell) * ${CELL.toFixed(1)};
        float side = min(edge.x, edge.y);
        vec3 paint = mix(grass, grass2, mod(which.x + which.y, 2.0));
        paint = mix(path, paint, smoothstep(${(PATH / 2).toFixed(2)} - max(w.x, w.y), ${(PATH / 2).toFixed(2)} + max(w.x, w.y), side));
        paint = mix(paint, far, smoothstep(70.0, 175.0, distance(spot.xz, eye.xz)));
        gl_FragColor = vec4(paint, 1.0);
        #include <colorspace_fragment>
      }
    `,
  })
const paints = new Map(LOOKS.map((look) => [look, Object.fromEntries(Object.entries(look).map(([k, v]) => [k, new Color(v)]))]))

const Land = memo(function Land({ data, film, eye }: Stage) {
  const ref = useRef<Mesh>(null)
  const above = useRef<Mesh>(null)
  const [land, sky] = useMemo(() => [makeLand(), makeSky()], [])
  useLayoutEffect(
    () => () => {
      land.dispose()
      sky.dispose()
    },
    [land, sky],
  )
  const first = useRef(true)
  useFrame((_, dt) => {
    const { x } = film.current.w
    const colors = paints.get(lookOf(nearRope(data, x)))! as Record<keyof Look, Color>
    // Si passa da una luce all'altra in un paio di secondi.
    const ease = first.current ? 1 : Math.min(1, dt * 1.6)
    first.current = false
    for (const key of ['far', 'grass', 'grass2', 'path'] as const) (land.uniforms[key]!.value as Color).lerp(colors[key], ease)
    ;(land.uniforms.eye!.value as Vector3).copy(eye.current)
    for (const key of ['far', 'sky'] as const) (sky.uniforms[key]!.value as Color).lerp(colors[key], ease)
    above.current?.position.set(eye.current.x + AWAY.x * 260, 0, eye.current.z + AWAY.z * 260)
    ref.current?.position.set(x + AWAY.x * 120, -HIGH, AWAY.z * 120)
  })
  return (
    <>
      <mesh ref={above} geometry={skyShape} material={sky} rotation={[0, SIDE, 0]} renderOrder={-1} frustumCulled={false} dispose={null} />
      <mesh ref={ref} geometry={landShape} material={land} frustumCulled={false} dispose={null} />
    </>
  )
})

// ---------------------------------------------------------------- Tutto quello che c'è intorno

/** Quante copie al massimo si vedono insieme. */
const ROOM = {
  torre: 4,
  foglia: 16,
  sostegno: 8,
  ruota: 8,
  cabina: 64,
  giostra: 10,
  lampione: 40,
  tendone: 14,
  tendone2: 14,
  tendone3: 14,
  persona: 45,
  persona2: 45,
  persona3: 45,
  persona4: 45,
  albero: 64,
  chiosco: 30,
}
type Thing = keyof typeof ROOM
const TINTS: Partial<Record<Thing, string>> = {
  tendone: '#ff5a4e',
  tendone2: '#4aa9e8',
  tendone3: '#19b795',
  cabina: '#ffc531',
  persona: '#ff8270',
  persona2: '#74ccff',
  persona3: '#ffc531',
  persona4: '#4be0b0',
}
const STREAKS = 9
const PEOPLE = ['persona', 'persona2', 'persona3', 'persona4'] as const
const NAMES = Object.keys(ROOM) as Thing[]
/** La ruota panoramica: dove ha il perno e quanto è larga (WHEEL_UP e WHEEL_R in tightrope.py). */
const WHEEL = { up: 8.2, r: 6.6, cabins: 8 }

const spot = new Vector3()
const facing = new Quaternion()
const angles = new Euler()
const big = new Vector3()
const place = new Matrix4()
function put(pool: InstancedMesh | null | undefined, matrix: Matrix4) {
  if (pool && pool.count < pool.instanceMatrix.count) pool.setMatrixAt(pool.count++, matrix)
}
const at = (x: number, y: number, z: number, s: number, turn = 0, roll = 0, tilt = 0) =>
  place.compose(spot.set(x, y, z), facing.setFromEuler(angles.set(tilt, turn, roll)), big.set(s, s, s))

const string = new CylinderGeometry(1, 1, 1, 6, 1, true).translate(0, 0.5, 0)
const up = new Vector3(0, 1, 0)
/** Una corda tesa fra due punti. */
function stretch(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, thick: number) {
  spot.set(x1 - x0, y1 - y0, z1 - z0)
  const long = spot.length()
  facing.setFromUnitVectors(up, spot.divideScalar(long || 1))
  return place.compose(spot.set(x0, y0, z0), facing, big.set(thick, long, thick))
}

/** Dove passa la corda: quanto è giù e quanto è di lato, nel punto x; chi cammina la porta con sé. */
const [SAG, SWING] = [0.42, 0.3]
function ropeSpot(rope: Rope, x: number, hero: number, tick: number): [y: number, z: number] {
  const [from, to] = rope
  const p = Math.max(0, Math.min(1, (x - from) / (to - from)))
  const h = Math.max(0.02, Math.min(0.98, (hero - from) / (to - from)))
  const share = p < h ? p / h : (1 - p) / (1 - h)
  const sideways = hero > from && hero < to ? -swayAt(rope, hero, tick) * SWING * share : 0
  return [-SAG * 4 * p * (1 - p), sideways]
}
export const heroSpot = (data: BalanceData, x: number, tick: number): [y: number, z: number] => {
  const rope = data.ropes.find(([from, to]) => x >= from && x < to)
  return rope ? ropeSpot(rope, x, x, tick) : [0, 0]
}

const Around = memo(function Around({ data, film, eye }: Stage) {
  const pools = useRef<Partial<Record<Thing, InstancedMesh | null>>>({})
  const ropes = useRef<InstancedMesh>(null)
  const shades = useRef<InstancedMesh>(null)
  const streaks = useRef<InstancedMesh>(null)
  const cord = useMemo(() => new MeshBasicMaterial({ color: '#ffe08a' }), [])
  const air = useMemo(() => new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.6 }), [])
  useFrame(({ clock }) => {
    const { w, was, part } = film.current
    const t = calm ? 0 : clock.elapsedTime
    const tick = Math.max(0, w.tick - 1 + part)
    const x = was.x + (w.x - was.x) * part
    const all = pools.current
    const every = [...NAMES.map((n) => all[n]), ropes.current, shades.current, streaks.current]
    for (const pool of every) if (pool) pool.count = 0
    const unitOf = (pool: InstancedMesh | null | undefined) => (pool?.userData.unit as number | undefined) ?? 1
    const add = (name: Thing, px: number, y: number, z: number, s = 1, turn = 0, roll = 0) =>
      put(all[name], at(px, y, z, s * unitOf(all[name]), turn, roll))
    const shade = (px: number, z: number, wide: number) =>
      put(shades.current, place.compose(spot.set(px + wide * 0.1, 0.06 - HIGH, z - wide * 0.06), facing.identity(), big.set(wide, 1, wide)))

    // Il luna park: si guardano i quadrati davanti alla telecamera, dal più vicino.
    const from = eye.current
    const reach = Math.ceil(FAR / CELL)
    const [ci, cj] = [Math.floor(from.x / CELL), Math.floor(from.z / CELL)]
    for (let i = ci - reach; i <= ci + 3; i++)
      for (let j = cj - reach; j <= cj + 3; j++) {
        const [px, pz] = [(i + 0.5) * CELL, (j + 0.5) * CELL]
        const [dx, dz] = [px - from.x, pz - from.z]
        const deep = dx * AWAY.x + dz * AWAY.z
        if (deep < NEAR || deep > FAR || Math.abs(dx * RIGHT.x + dz * RIGHT.z) > deep * 0.3 + 11) continue
        const n = i * 57 + j * 131
        const pick = chance(n)
        // In fondo le cose spuntano piano, non di colpo.
        const s = smooth((FAR - deep) / 25)
        // Tutto guarda verso di noi, un po' di sbieco.
        const turn = SIDE + (chance(n + 3) - 0.5) * 0.7
        // Sotto la corda ci sono solo alberi: le torri devono avere posto.
        const kind = pz > -9 && pz < 9 ? 1 : pick
        if (kind < 0.36) {
          add((['tendone', 'tendone2', 'tendone3'] as const)[Math.floor(chance(n + 7) * 3)]!, px, -HIGH, pz, s, turn)
          shade(px, pz, 11 * s)
        } else if (kind < 0.47) {
          add('sostegno', px, -HIGH, pz, s, turn)
          const spin = t * 0.25 + n
          const hub = -HIGH + WHEEL.up * s
          add('ruota', px, hub, pz, s, turn, spin)
          for (let c = 0; c < WHEEL.cabins; c++) {
            const a = spin + (c / WHEEL.cabins) * Math.PI * 2
            const out = Math.cos(a) * WHEEL.r * s
            add('cabina', px + Math.cos(turn) * out, hub + Math.sin(a) * WHEEL.r * s, pz - Math.sin(turn) * out, s, turn)
          }
          shade(px, pz, 10 * s)
        } else if (kind < 0.6) {
          add('giostra', px, -HIGH, pz, s, t * 0.5 + n)
          shade(px, pz, 11 * s)
        } else if (kind < 0.82) {
          for (let k = 0; k < 2; k++) {
            const [kx, kz] = [px + RIGHT.x * (k * 6.4 - 3.2), pz + RIGHT.z * (k * 6.4 - 3.2)]
            add('chiosco', kx, -HIGH, kz, s, turn)
            shade(kx, kz, 4.6 * s)
          }
        } else
          for (let k = 0; k < 3; k++) {
            const [kx, kz] = [px + (chance(n + k * 5) - 0.5) * 9.5, pz + (chance(n + k * 9 + 2) - 0.5) * 9.5]
            add('albero', kx, -HIGH, kz, (0.95 + chance(n + k) * 0.35) * s, k)
            shade(kx, kz, 4 * s)
          }
        add('lampione', px - CELL / 2 + 1.7, -HIGH, pz - CELL / 2 + 1.7, s)
        // La gente passeggia sui vialetti.
        if (deep < 100)
          for (let k = 0; k < 3; k++) {
            const along = (chance(n + k * 17) + t * 0.03 * (k % 2 ? 1 : -1) + 40) % 1
            const [gx, gz] =
              k === 2 ? [px - CELL / 2 + 0.6, pz + (along - 0.5) * CELL] : [px + (along - 0.5) * CELL, pz - CELL / 2 + k * 0.9 - 0.4]
            const hop = Math.abs(Math.sin(t * 5 + n + k * 2)) * 0.12
            add(PEOPLE[Math.floor(chance(n + k * 23) * 4)]!, gx, hop - HIGH, gz, 1.15, k % 2 ? 0.4 : 1.5)
          }
      }

    // Le torri e le corde: questa, e quelle prima e dopo.
    const n = nearRope(data, x)
    for (let k = Math.max(0, n - 2); k <= Math.min(data.ropes.length - 1, n + 1); k++) {
      const rope = data.ropes[k]!
      add('torre', rope[0] - TOWER / 2, 0, 0)
      shade(rope[0] - TOWER / 2, 0, 6)
      if (k > n) continue
      const [a, b] = [rope[0] - 0.4, rope[1] + 0.4]
      const [before, after] = x > a && x < b ? [10, 5] : [12, 0]
      const middle = after ? x : b
      let last = [a, 0, 0] as [number, number, number]
      for (let q = 1; q <= before + after; q++) {
        const px = q <= before ? a + ((middle - a) * q) / before : middle + ((b - middle) * (q - before)) / after
        const next: [number, number, number] = [px, ...ropeSpot(rope, px, x, tick)]
        put(ropes.current, stretch(...last, ...next, 0.055))
        last = next
      }
    }

    // Il vento: foglie e scie che attraversano lo schermo.
    const wind = windSoon(data, x)
    if (wind && !w.over) {
      const [hy, hz] = heroSpot(data, x, tick)
      const wide = 9
      const fly = (k: number, speed: number) => (((chance(k) * wide + t * speed) % wide) - wide / 2) * wind.side
      const strong = wind.now ? 1 : 0.55
      for (let k = 0; k < ROOM.foglia * strong; k++) {
        const u = fly(k, 7 + chance(k + 40) * 4)
        const v = chance(k + 20) * 7 - 2.6 + Math.sin(t * 5 + k) * 0.25
        const deep = 0.4 - chance(k + 60) * 3.5
        add('foglia', x + RIGHT.x * u - AWAY.x * deep, hy + v, hz + RIGHT.z * u - AWAY.z * deep, 1.1, t * 5 + k, t * 7 + k * 2)
      }
      for (let k = 0; k < STREAKS * strong; k++) {
        const u = fly(k + 90, 13)
        const v = chance(k + 70) * 6.4 - 2.2
        put(
          streaks.current,
          stretch(x + RIGHT.x * u, hy + v, hz + RIGHT.z * u, x + RIGHT.x * (u + 1.3), hy + v, hz + RIGHT.z * (u + 1.3), 0.022),
        )
      }
    }
    for (const pool of every) {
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
          pack="tightrope"
          name={name.replace(/\d$/, '')}
          tint={TINTS[name]}
          room={ROOM[name]}
        />
      ))}
      <instancedMesh ref={ropes} args={[string, cord, 64]} count={0} dispose={null} frustumCulled={false} />
      <instancedMesh ref={streaks} args={[string, air, STREAKS]} count={0} dispose={null} frustumCulled={false} />
      <instancedMesh ref={shades} args={[spotShape, spotPaint, 150]} count={0} dispose={null} frustumCulled={false} />
    </>
  )
})

// ---------------------------------------------------------------- Chi cammina

const ball = new SphereGeometry(1, 12, 9)
const dark = new MeshBasicMaterial({ color: '#1d1445' })
/** Quanto sta su il corpo, dove tiene l'asta, e quanto è lunga da un lato (pole in tightrope.py). */
const [BODY_UP, POLE_UP, POLE_OUT, ARM] = [0.98, 0.8, 0.66, 2.12]
/** Come si inclina l'asta per quello che c'è sopra, e per dove si sta spingendo. */
const [TILT_LOAD, TILT_PUSH] = [0.16, 0.2]
/** La caduta: quanto dura, in secondi, e dove aspetta la rete. */
const [DROP, NET] = [0.58, 2.7]

type Rider = { color: string; shape: AvatarShape }
const Hero = memo(function Hero({ data, film, color, shape }: { data: BalanceData; film: RefObject<Film> } & Rider) {
  const ref = useRef<Group>(null)
  const body = useRef<Group>(null)
  const pole = useRef<Group>(null)
  const net = useRef<Group>(null)
  const legs = useRef<InstancedMesh>(null)
  const shoes = useRef<(Mesh | null)[]>([])
  const things = useRef<Partial<Record<LoadKind, Group | null>>>({})
  const tilt = useRef(0)
  useFrame(({ clock }, dt) => {
    const { w, was, part, fell } = film.current
    if (!ref.current || !body.current || !pole.current || !net.current || !legs.current) return
    const t = calm ? 0 : clock.elapsedTime
    const x = was.x + (w.x - was.x) * part
    const lean = was.lean + (w.lean - was.lean) * part
    const [y, z] = heroSpot(data, x, Math.max(0, w.tick - 1 + part))
    const side = lean > 0 ? 1 : -1

    // Cadendo si gira su un fianco, e atterra nella rete con un rimbalzo.
    const down = fell === null ? 0 : (performance.now() - fell) / 1000
    let [drop, out, turn] = [0, 0, lean]
    if (fell !== null) {
      const k = Math.min(1, down / DROP)
      const land = NET - 0.32
      const after = Math.max(0, down - DROP)
      const hop = after < 0.7 ? Math.max(0, after * (0.7 - after) * 7.5) : 0
      drop = land * k * k - hop
      out = 0.75 * k
      turn = lean + (side * 1.5 - lean) * k
    }
    ref.current.position.set(x, y - drop, z - side * out)
    ref.current.rotation.x = -turn
    net.current.visible = fell !== null
    if (fell !== null) {
      const rise = smooth(down / (DROP * 0.8))
      const give = down > DROP ? Math.sin(Math.min(1, (down - DROP) / 0.35) * Math.PI) * 0.22 : 0
      net.current.position.set(x, y - NET - (1 - rise) * 4 - give, z - side * 1.05)
    }

    // I passi: un piede avanti all'altro, sulla corda.
    const stride = w.x * (w.running ? 2.6 : 3.6)
    const swing = w.over ? 0.2 : Math.sin(stride) * (w.running ? 0.34 : 0.24)
    body.current.position.y = BODY_UP + (w.over ? 0 : Math.abs(Math.cos(stride)) * 0.06)
    body.current.rotation.z = w.running ? -0.12 : 0
    legs.current.count = 0
    for (const s of [0, 1]) {
      const step = s ? swing : -swing
      const lift = Math.max(0, (s ? 1 : -1) * Math.cos(stride)) * 0.12
      put(legs.current, stretch(0, 0.55, s ? 0.16 : -0.16, step, 0.1 + lift, s ? 0.03 : -0.03, 0.055))
      shoes.current[s]?.position.set(step + 0.05, 0.09 + lift, s ? 0.03 : -0.03)
    }
    legs.current.instanceMatrix.needsUpdate = true

    // L'asta: pende dal lato più pesante, e da quello dove si spinge.
    let want = w.hold && !w.over ? (w.hold === 1 ? -TILT_PUSH : TILT_PUSH) : 0
    for (const kind of LOAD_KINDS) if (things.current[kind]) things.current[kind]!.visible = false
    for (const { load, stage } of loadsNear(data, x)) {
      const [, , s, kind, weight] = load
      if (!stage) want += Math.sign(weight) * s * TILT_LOAD
      const it = things.current[kind]
      if (!it || w.over) continue
      it.visible = true
      // Arrivano dall'alto e di lato; poi se ne vanno in alto, e il gattino salta giù.
      const off = Math.abs(stage) ** 1.6
      const high = kind === 'gattino' && stage > 0 ? -7 * off + 3 * stage : kind === 'gattino' ? 7 * off : 4.5 * off
      it.position.set(0, -0.2 + high + (kind === 'palloncini' ? -0.05 : 0), -s * (ARM - 0.06) - s * off * 2.4)
      it.rotation.set(kind === 'palloncini' ? Math.sin(t * 2.4) * 0.12 : 0, stage && kind === 'uccellino' ? s * 1.2 : 0, 0)
      it.scale.setScalar(1.25 + (stage ? 0 : Math.sin(t * 5) * 0.03))
    }
    tilt.current += (want - tilt.current) * Math.min(1, dt * 9)
    pole.current.rotation.x = -tilt.current
  })
  return (
    <>
      <group ref={ref}>
        <group ref={body}>
          {/* Girato un po' verso di noi: la faccia si vede bene. */}
          <group rotation={[0, -0.42, 0]}>
            <Friend size={0.6} color={color} shape={shape} up={0.05} />
          </group>
        </group>
        <instancedMesh ref={legs} args={[string, dark, 2]} frustumCulled={false} dispose={null} />
        {[0, 1].map((i) => (
          <mesh
            key={i}
            ref={(it) => void (shoes.current[i] = it)}
            geometry={ball}
            material={dark}
            scale={[0.16, 0.08, 0.1]}
            dispose={null}
          />
        ))}
        <group ref={pole} position={[POLE_OUT, POLE_UP, 0]}>
          <Model pack="tightrope" name="asta" />
          {[-1, 1].map((s) => (
            <mesh key={s} geometry={ball} position={[0.02, 0.02, s * 0.48]} scale={0.15} dispose={null}>
              <meshBasicMaterial color={color} />
            </mesh>
          ))}
          {LOAD_KINDS.map((kind) => (
            <group key={kind} ref={(it) => void (things.current[kind] = it)} visible={false}>
              <Model pack="tightrope" name={kind} />
            </group>
          ))}
        </group>
      </group>
      <group ref={net} visible={false} scale={0.82}>
        <Model pack="tightrope" name="rete" />
      </group>
    </>
  )
})

/** Avvisa quando la scena si è disegnata per la prima volta. */
function Ready({ onReady }: { onReady: () => void }) {
  const frames = useRef(0)
  useFrame(() => {
    if (++frames.current === 2) onReady()
  })
  return null
}

type Props = { data: BalanceData; film: RefObject<Film>; onReady: () => void } & Rider

export default memo(function RopeScene({ data, film, onReady, color, shape }: Props) {
  const eye = useRef(new Vector3(20, 4, 12))
  return (
    <Canvas flat dpr={[1, 2]} onCreated={quickStart} camera={{ fov: FOV, near: 3, far: 330, position: [14, 4, 11] }}>
      <Eye film={film} eye={eye} />
      <Land data={data} film={film} eye={eye} />
      <Around data={data} film={film} eye={eye} />
      <Hero data={data} film={film} color={color} shape={shape} />
      <Ready onReady={onReady} />
    </Canvas>
  )
})
