import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { memo, useLayoutEffect, useMemo, useRef, type ReactNode, type RefObject } from 'react'
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
  DoubleSide,
  DynamicDrawUsage,
  Euler,
  LinearFilter,
  Matrix4,
  MeshBasicMaterial,
  PlaneGeometry,
  Quaternion,
  RingGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
  type Group,
  type InstancedMesh,
  type Mesh,
} from 'three'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import {
  CELL,
  COLS,
  headingOf,
  LAND,
  LONG,
  ROWS,
  TICK_MS,
  TRAIL_R,
  VOID,
  WIDE,
  type ConquestData,
  type FoeKind,
  type Spot,
  type World,
} from '../../../../shared/conquest.ts'
import { Frame } from '../scene/Frame.tsx'
import { Friend } from '../scene/Friend.tsx'
import { Pool, preload } from '../scene/models.tsx'
import { spotPaint, spotShape } from '../scene/Shadow.tsx'
import { quickStart } from '../scene/Toon.tsx'
import { DANGER, lookOf } from './look.ts'

preload('friends', 'conquest')

/*
 * L'arena in 3D, vista quasi dall'alto e sempre tutta intera. Un'unità è un metro, il centro della pista è l'origine.
 * Pista e territorio sono un rettangolo solo: chi c'è in ogni quadretto sta in una piccola immagine (Floor), e la scheda
 * grafica ne ricava bordi tondi e spessore. Nemici, gettoni e stelle sono poche copie sempre uguali, riusate a ogni arena.
 */

/** Quello che la scena legge a ogni fotogramma. */
export type Film = {
  world: World
  /** Dov'erano tutti allo scatto prima, e quanto del prossimo è già passato. */
  was: { x: number; y: number; foes: Spot[] }
  part: number
  /** La scia: x e y di ogni punto, dalla casa a chi gioca. */
  path: number[]
  /** La scia appena spezzata, che diventa rossa e sparisce. */
  broken: { path: number[]; at: number } | null
}
/** Dove cade sullo schermo un punto della pista, in parti della larghezza e dell'altezza. */
export type Finder = (x: number, y: number) => [left: number, top: number]

const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
const TILT = (66 * Math.PI) / 180
/** Quanto è alto il territorio conquistato, e di quanto così si sposta in su sullo schermo. */
const HIGH = 0.4
const LIFT = HIGH / Math.tan(TILT)
const THICK = 0.9
const [HALF_W, HALF_L] = [WIDE / 2, LONG / 2]
const CORNERS = [-1, 1].flatMap((i) => [[i * (HALF_W + 0.35), 0, -HALF_L - 0.5] as const, [i * (HALF_W + 0.35), 0, HALF_L + 0.9] as const])

// ---------------------------------------------------------------- La pista

const MARGIN = 2
const floorShape = new PlaneGeometry(WIDE + MARGIN * 2, LONG + MARGIN * 2).rotateX(-Math.PI / 2)
const floorPaint = (map: DataTexture, land: string) =>
  new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: {
      map: { value: map },
      size: { value: new Vector2(WIDE, LONG) },
      land: { value: new Color(land) },
      tile: { value: new Color() },
      tile2: { value: new Color() },
      side: { value: new Color() },
      flash: { value: 0 },
    },
    vertexShader: /* glsl */ `
      uniform vec2 size;
      varying vec2 spot;
      void main() {
        spot = position.xz + size * 0.5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      uniform vec2 size;
      uniform vec3 land;
      uniform vec3 tile;
      uniform vec3 tile2;
      uniform vec3 side;
      uniform float flash;
      varying vec2 spot;

      // r: è pista. g: è conquistato. b: è appena stato conquistato.
      vec4 at(vec2 p) { return texture2D(map, p / size); }
      float cut(float v) {
        float w = max(fwidth(v), 0.02) * 0.7;
        return smoothstep(0.5 - w, 0.5 + w, v);
      }

      void main() {
        vec4 here = at(spot);
        vec4 up = at(spot + vec2(0.0, ${LIFT.toFixed(3)}));

        // La piattaforma: il piano e, sotto il bordo, il suo spessore.
        float thick = ${(THICK / Math.tan(TILT)).toFixed(3)};
        float below = max(at(spot - vec2(0.0, thick * 0.5)).r, at(spot - vec2(0.0, thick)).r);
        vec2 square = floor(spot);
        vec3 paint = mix(tile, tile2, mod(square.x + square.y, 2.0));
        float base = cut(here.r);
        paint = mix(side, paint, base);
        float seen = max(base, cut(below));

        // L'ombra del territorio, poi il suo fianco, poi il piano di sopra con il bordo chiaro.
        float shade = cut(at(spot - vec2(0.16, 0.12)).g) * base;
        paint = mix(paint, paint * vec3(0.72, 0.68, 0.86), shade);
        float body = max(cut(here.g), cut(up.g));
        float top = cut(up.g);
        vec3 wall = land * vec3(0.62, 0.56, 0.76);
        float line = step(0.5, fract((spot.x + spot.y) * 0.5));
        vec3 roof = land * (0.955 + 0.045 * line);
        roof = mix(mix(land, vec3(1.0), 0.45), roof, smoothstep(0.66, 0.74, up.g));
        roof = mix(roof, vec3(1.0), clamp(up.b * flash, 0.0, 1.0) * 0.85);
        paint = mix(paint, mix(wall, roof, top), body);
        seen = max(seen, body);

        if (seen < 0.01) discard;
        gl_FragColor = vec4(paint, seen);
        #include <colorspace_fragment>
      }
    `,
  })

/** Somma di un quadretto e dei suoi vicini, fino a `reach`: così i bordi a scalini diventano tondi. */
function soften(from: Uint8Array, to: Uint8Array, channel: number, reach: number, is: (cell: number, i: number) => boolean) {
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      let sum = 0
      for (let dr = -reach; dr <= reach; dr++)
        for (let dc = -reach; dc <= reach; dc++) {
          const [nr, nc] = [r + dr, c + dc]
          if (nr < 0 || nc < 0 || nr >= ROWS || nc >= COLS) continue
          const i = nr * COLS + nc
          if (is(from[i]!, i)) sum += (reach + 1 - Math.abs(dr)) * (reach + 1 - Math.abs(dc))
        }
      // La cornice dell'immagine resta vuota: fuori dalla pista si legge quella.
      to[((r + 1) * (COLS + 2) + c + 1) * 4 + channel] = Math.round((sum / (reach + 1) ** 4) * 255)
    }
}

type Stage = { film: RefObject<Film> }
/** Un'immagine con una cornice vuota attorno, un punto per quadretto. */
const [MAP_W, MAP_H] = [COLS + 2, ROWS + 2]

const Floor = memo(function Floor({ film, color }: Stage & { color: string }) {
  const ref = useRef<Mesh>(null)
  const { map, paint } = useMemo(() => {
    const image = new DataTexture(new Uint8Array(MAP_W * MAP_H * 4), MAP_W, MAP_H)
    image.magFilter = image.minFilter = LinearFilter
    const material = floorPaint(image, color)
    // Un punto è un quadretto; con la cornice l'immagine è un po' più grande della pista.
    material.fragmentShader = material.fragmentShader.replace(
      'texture2D(map, p / size)',
      `texture2D(map, (p / size * vec2(${COLS}.0, ${ROWS}.0) + 1.0) / vec2(${MAP_W}.0, ${MAP_H}.0))`,
    )
    return { map: image, paint: material }
  }, [color])
  useLayoutEffect(
    () => () => {
      map.dispose()
      paint.dispose()
    },
    [map, paint],
  )
  const shown = useRef({ version: -1, arena: -1, cells: new Uint8Array(COLS * ROWS), at: 0 })
  useFrame(() => {
    const { world } = film.current
    const last = shown.current
    if (last.version !== world.version) {
      const pixels = map.image.data as Uint8Array
      const fresh = last.arena !== world.arena
      if (fresh) soften(world.cells, pixels, 0, 2, (cell) => cell !== VOID)
      soften(world.cells, pixels, 1, 1, (cell) => cell === LAND)
      soften(world.cells, pixels, 2, 1, (cell, i) => !fresh && cell === LAND && last.cells[i] !== LAND)
      map.needsUpdate = true
      last.cells.set(world.cells)
      last.version = world.version
      last.arena = world.arena
      last.at = performance.now()
      const look = lookOf(world.arena)
      for (const name of ['tile', 'tile2', 'side'] as const) (paint.uniforms[name]!.value as Color).set(look[name])
    }
    paint.uniforms.flash!.value = Math.max(0, 1 - (performance.now() - last.at) / 520)
  })
  return <mesh ref={ref} geometry={floorShape} material={paint} renderOrder={-10} dispose={null} />
})

// ---------------------------------------------------------------- La scia

/** Al massimo tanti punti: per i giri lunghissimi se ne salta qualcuno. */
const POINTS = 900
const ROUND = 8
function useRibbon(color: string, opacity: number, order: number) {
  return useMemo(() => {
    const geometry = new BufferGeometry()
    const spots = new BufferAttribute(new Float32Array((POINTS + 1) * 6 + (ROUND + 2) * 3), 3).setUsage(DynamicDrawUsage)
    geometry.setAttribute('position', spots)
    const index: number[] = []
    for (let i = 0; i < POINTS; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    geometry.setIndex(index)
    const material = new MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: DoubleSide })
    /** Stende il nastro lungo il percorso, largo così (metà). */
    const lay = (path: number[], half: number) => {
      const count = path.length / 2
      const jump = Math.max(1, Math.ceil(count / POINTS))
      let n = 0
      let [px, py, nx, ny] = [path[0]!, path[1]!, 0, 0]
      for (let i = 0; i < count; i = i === count - 1 ? count : Math.min(count - 1, i + jump)) {
        const [x, y] = [path[i * 2]!, path[i * 2 + 1]!]
        const next = Math.min(count - 1, i + jump)
        const [dx, dy] = [path[next * 2]! - px, path[next * 2 + 1]! - py]
        const long = Math.hypot(dx, dy)
        if (long > 1e-4) [nx, ny] = [-dy / long, dx / long]
        spots.setXYZ(n * 2, x + nx * half - HALF_W, 0, y + ny * half - HALF_L)
        spots.setXYZ(n * 2 + 1, x - nx * half - HALF_W, 0, y - ny * half - HALF_L)
        n++
        ;[px, py] = [x, y]
      }
      geometry.setDrawRange(0, Math.max(0, n - 1) * 6)
      spots.needsUpdate = true
    }
    return { geometry, material, lay, order }
  }, [color, opacity, order])
}

const RED = new Color(DANGER)
const Trail = memo(function Trail({ film, color }: Stage & { color: string }) {
  const edge = useRibbon('#ffffff', 0.9, -6)
  const heart = useRibbon(color, 1, -5)
  const own = useMemo(() => new Color(color), [color])
  const refs = [useRef<Mesh>(null), useRef<Mesh>(null)]
  useLayoutEffect(
    () => () =>
      [edge, heart].forEach(({ geometry, material }) => {
        geometry.dispose()
        material.dispose()
      }),
    [edge, heart],
  )
  useFrame(() => {
    const { path, broken, world, was, part } = film.current
    const gone = broken ? (performance.now() - broken.at) / 420 : 1
    const show = gone < 1 ? broken!.path : path
    const seen = show.length >= 4
    for (const ref of refs) if (ref.current) ref.current.visible = seen
    if (!seen) return
    // L'ultimo punto è proprio sotto a chi gioca.
    const now = gone < 1 ? show : [...show.slice(0, -2), was.x + (world.x - was.x) * part, was.y + (world.y - was.y) * part]
    const thin = gone < 1 ? 1 - gone * gone : 1
    edge.lay(now, (TRAIL_R + 0.03) * thin)
    heart.lay(now, (TRAIL_R - 0.07) * thin)
    heart.material.color.copy(gone < 1 ? RED : own)
  })
  return (
    <>
      {[edge, heart].map(({ geometry, material, order }, i) => (
        <mesh
          key={order}
          ref={refs[i]}
          geometry={geometry}
          material={material}
          position={[0, 0.02, 0]}
          renderOrder={order}
          frustumCulled={false}
          visible={false}
          dispose={null}
        />
      ))}
    </>
  )
})

// ---------------------------------------------------------------- Nemici, gettoni e stelle

const THINGS = { pallina: 10, ape: 10, auto: 10, coin: 5, x2: 2, x3: 2 }
type Thing = keyof typeof THINGS
const NAMES = Object.keys(THINGS) as Thing[]
/** Le ombre: larghezza e profondità. */
const SHADE: Record<Thing, [number, number]> = {
  pallina: [1.15, 1],
  ape: [0.95, 0.8],
  auto: [1.3, 1.1],
  coin: [0.75, 0.5],
  x2: [1.4, 1],
  x3: [1.4, 1],
}
/** Nemici e gettoni sono un po' più grandi del vero: così si leggono anche sui telefoni piccoli. */
const SIZE: Record<Thing, number> = { pallina: 1.25, ape: 1.5, auto: 1.3, coin: 1.45, x2: 1.3, x3: 1.3 }

const spot = new Vector3()
const facing = new Quaternion()
const angles = new Euler()
const big = new Vector3()
const place = new Matrix4()
function put(pool: InstancedMesh | null | undefined, x: number, y: number, z: number, w: number, h: number, d: number, turn = 0, roll = 0) {
  if (!pool || pool.count >= pool.instanceMatrix.count) return
  place.compose(spot.set(x, y, z), facing.setFromEuler(angles.set(0, turn, roll)), big.set(w, h, d))
  pool.setMatrixAt(pool.count++, place)
}

/** Fin dove arriva chi carica in quella direzione: fino al bordo, o al territorio. */
function reachOf({ cells }: World, x: number, y: number, vx: number, vy: number) {
  for (let far = 0.5; far < 30; far += CELL) {
    const cell = cells[Math.floor((y + vy * far) / CELL) * COLS + Math.floor((x + vx * far) / CELL)]
    if (cell === undefined || cell === VOID || cell === LAND || x + vx * far < 0 || x + vx * far >= WIDE) return far
  }
  return 30
}

type Looks = { grow: number; turn: number }
const Things = memo(function Things({ data, film }: Stage & { data: ConquestData }) {
  const pools = useRef<Partial<Record<Thing, InstancedMesh | null>>>({})
  const shades = useRef<InstancedMesh>(null)
  const beams = useRef<InstancedMesh>(null)
  /** Quanto è cresciuto e dove guarda ognuno, per farlo cambiare con dolcezza. */
  const looks = useRef<{ arena: number; foes: Looks[]; coins: Looks[]; stars: Looks[] }>({ arena: -1, foes: [], coins: [], stars: [] })
  const beam = useMemo(() => new PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0.5, 0, 0), [])
  const beamPaint = useMemo(() => new MeshBasicMaterial({ color: DANGER, transparent: true, opacity: 0.35, depthWrite: false }), [])
  useFrame(({ clock }, dt) => {
    const { world, was, part } = film.current
    const arena = data.arenas[world.arena]!
    const t = calm ? 0 : clock.elapsedTime
    const all = pools.current
    const mine = looks.current
    if (mine.arena !== world.arena) {
      const none = () => ({ grow: 0, turn: 0 })
      looks.current = { arena: world.arena, foes: world.foes.map(none), coins: world.coins.map(none), stars: world.stars.map(none) }
    }
    const { foes, coins, stars } = looks.current
    for (const pool of [...NAMES.map((n) => all[n]), shades.current, beams.current]) if (pool) pool.count = 0
    const add = (name: Thing, x: number, y: number, up: number, s: number, turn: number, roll = 0) => {
      if (s < 0.02) return
      const unit = s * SIZE[name] * ((all[name]?.userData.unit as number | undefined) ?? 1)
      put(all[name], x - HALF_W, up, y - HALF_L, unit, unit, unit, turn, roll)
      const [w, d] = SHADE[name]
      const thin = s * SIZE[name] * (1 - Math.min(0.4, up * 0.3))
      put(shades.current, x - HALF_W + 0.1, 0.03, y - HALF_L - 0.04, w * thin, 1, d * thin)
    }
    /** Compare crescendo, sparisce in un attimo. */
    const ease = (look: Looks, there: boolean) => {
      look.grow = Math.max(0, Math.min(1, look.grow + dt * (there ? 4 : -4.5)))
      return look.grow * (1 + Math.sin(look.grow * Math.PI) * 0.35)
    }

    world.foes.forEach((foe, i) => {
      const look = foes[i]!
      const from = was.foes[i] ?? [foe.x, foe.y]
      const [x, y] = [from[0] + (foe.x - from[0]) * part, from[1] + (foe.y - from[1]) * part]
      const s = ease(look, !foe.caged)
      const want = -Math.atan2(foe.vy, foe.vx)
      let off = (want - look.turn) % (Math.PI * 2)
      if (off > Math.PI) off -= Math.PI * 2
      if (off < -Math.PI) off += Math.PI * 2
      look.turn += foe.caged ? dt * 14 : off * Math.min(1, dt * 14)
      const kind: FoeKind = foe.kind
      if (kind === 'pallina') add(kind, x, y, Math.abs(Math.sin(t * 5.2 + i)) * 0.35, s, look.turn, 0.3)
      else if (kind === 'ape') add(kind, x, y, 0.28 + Math.sin(t * 9 + i) * 0.07, s, look.turn, 0.35 + Math.sin(t * 40) * 0.05)
      else {
        const aiming = foe.mode === 1
        add(kind, x + (aiming ? Math.sin(t * 70) * 0.04 : 0), y, 0, s, look.turn, foe.mode === 2 ? 0.12 : 0)
        // Dove sta per caricare: una striscia rossa per terra, che lampeggia.
        if (aiming && !foe.caged)
          put(
            beams.current,
            x - HALF_W,
            0.04,
            y - HALF_L,
            reachOf(world, foe.x, foe.y, foe.vx, foe.vy),
            1,
            0.55 + Math.sin(t * 26) * 0.12,
            want,
          )
      }
    })
    arena.coins.forEach(([x, y], i) => add('coin', x, y, 0.06, ease(coins[i]!, world.coins[i]!), Math.sin(t * 2.6 + i * 1.3) * 0.45))
    arena.stars.forEach(([x, y, times], i) =>
      add(times === 3 ? 'x3' : 'x2', x, y, 0.1 + Math.sin(t * 3 + i) * 0.08, ease(stars[i]!, world.stars[i]!), Math.sin(t * 1.7) * 0.16),
    )
    for (const pool of [...NAMES.map((n) => all[n]), shades.current, beams.current]) {
      if (!pool) continue
      pool.visible = pool.count > 0
      pool.instanceMatrix.needsUpdate = true
    }
  })
  return (
    <>
      <instancedMesh ref={beams} args={[beam, beamPaint, 10]} count={0} renderOrder={-4} frustumCulled={false} />
      <instancedMesh ref={shades} args={[spotShape, spotPaint, 48]} count={0} renderOrder={-3} dispose={null} frustumCulled={false} />
      {NAMES.map((name) => (
        <Pool key={name} ref={(it) => void (pools.current[name] = it)} pack="conquest" name={name} room={THINGS[name]} />
      ))}
    </>
  )
})

// ---------------------------------------------------------------- Chi gioca

const ring = new RingGeometry(0.72, 0.86, 28).rotateX(-Math.PI / 2)
type Rider = { color: string; shape: AvatarShape }
const Hero = memo(function Hero({ film, color, shape }: Stage & Rider) {
  const ref = useRef<Group>(null)
  const body = useRef<Group>(null)
  const shade = useRef<Mesh>(null)
  const halo = useRef<Mesh>(null)
  const look = useRef({ up: HIGH, turn: -Math.PI / 2, hop: 0 })
  useFrame((_, dt) => {
    const { world, was, part } = film.current
    if (!ref.current || !body.current || !shade.current || !halo.current) return
    const mine = look.current
    const [dx, dy] = headingOf(world.head)
    mine.up += ((world.home ? HIGH : 0) - mine.up) * Math.min(1, dt * 18)
    // Fermo, guarda verso chi gioca.
    const want = world.moving ? -Math.atan2(dy, dx) : -Math.PI / 2
    let off = (want - mine.turn) % (Math.PI * 2)
    if (off > Math.PI) off -= Math.PI * 2
    if (off < -Math.PI) off += Math.PI * 2
    mine.turn += off * Math.min(1, dt * 16)
    mine.hop = world.moving ? mine.hop + dt * 13 : 0
    ref.current.position.set(was.x + (world.x - was.x) * part - HALF_W, 0, was.y + (world.y - was.y) * part - HALF_L)
    const hop = calm ? 0 : Math.abs(Math.sin(mine.hop))
    body.current.position.y = mine.up + 0.58 + hop * 0.2
    body.current.scale.set(1 + (1 - hop) * 0.05, 0.94 + hop * 0.1, 1 + (1 - hop) * 0.05)
    body.current.rotation.y = mine.turn
    halo.current.position.y = mine.up + 0.04
    shade.current.position.set(0.1, mine.up + 0.03, -0.04 - mine.up * 0.1)
  })
  return (
    <group ref={ref}>
      <mesh ref={shade} geometry={spotShape} material={spotPaint} scale={[1.75, 1, 1.6]} renderOrder={-2} dispose={null} />
      {/* Un cerchio chiaro sotto ai piedi: sul suo territorio, dello stesso colore, chi gioca si perderebbe. */}
      <mesh ref={halo} geometry={ring} renderOrder={-1} dispose={null}>
        <meshBasicMaterial color="#ffffff" transparent opacity={0.9} depthWrite={false} />
      </mesh>
      <group ref={body}>
        <Friend size={0.66} color={color} shape={shape} up={0.75} />
      </group>
    </group>
  )
})

// ---------------------------------------------------------------- L'insieme

/** Fra un'arena e l'altra la piattaforma se ne va rimpicciolendo, e la nuova arriva. */
function Platform({ film, children }: Stage & { children: ReactNode }) {
  const ref = useRef<Group>(null)
  useFrame(() => {
    const { world } = film.current
    const [leaving, coming] = [world.pause ? Math.max(0, 1 - (world.pause * TICK_MS) / 380) : 0, Math.min(1, (world.age * TICK_MS) / 380)]
    const s = calm ? 1 : world.pause ? 1 - leaving * leaving : world.arena ? 1 - (1 - coming) ** 3 : 1
    ref.current?.scale.setScalar(Math.max(0.001, s))
  })
  return <group ref={ref}>{children}</group>
}

/** Dice alla pagina dove cadono i punti della pista, e quando la scena si è vista la prima volta. */
function Report({ finder, onReady }: { finder: RefObject<Finder | null>; onReady: () => void }) {
  const camera = useThree((s) => s.camera)
  const frames = useRef(0)
  useLayoutEffect(() => {
    finder.current = (x, y) => {
      const at = new Vector3(x - HALF_W, 0.8, y - HALF_L).project(camera)
      return [(at.x + 1) / 2, (1 - at.y) / 2]
    }
  }, [camera, finder])
  useFrame(() => {
    if (++frames.current === 2) onReady()
  })
  return null
}

type Props = {
  data: ConquestData
  film: RefObject<Film>
  finder: RefObject<Finder | null>
  onReady: () => void
  /** Lo spazio da lasciare in alto ai cartelli e in basso al pollice, in punti. */
  top: number
  bottom: number
} & Rider

export default memo(function ArenaScene({ data, film, finder, onReady, top, bottom, color, shape }: Props) {
  return (
    <Canvas flat dpr={[1, 2]} onCreated={quickStart} camera={{ fov: 24, near: 1, far: 260, position: [0, 40, 18] }}>
      <Frame corners={CORNERS} tilt={TILT} top={top} bottom={bottom} />
      <Platform film={film}>
        <Floor film={film} color={color} />
        <Trail film={film} color={color} />
        <Things data={data} film={film} />
        <Hero film={film} color={color} shape={shape} />
      </Platform>
      <Report finder={finder} onReady={onReady} />
    </Canvas>
  )
})
