import type { AvatarShape } from '../../../../shared/avatar.ts'
import { faceOf } from '../../../components/Avatar.tsx'
import css from './Solid.module.css'

/*
 * I pezzi comuni dei giochi in isometria (Rullo di colore, Trenino a gettoni, Tennis in fiera, Giù per il fiume): come si passa dalle caselle allo
 * schermo, e le scatole con otto spigoli veri, che possono girarsi e mostrano solo le facce che si vedono.
 */

export type Vec3 = [x: number, y: number, z: number]

const HW = 10
const HH = 5
const ZH = 11
export const INK = '#1d1445'
/** Da dove guarda chi gioca: serve a capire quali facce si vedono. */
const VIEW: Vec3 = [1, 1, (2 * HH) / ZH]
/** La luce viene da dietro a sinistra, un po' dall'alto. */
const LIGHT: Vec3 = [-0.35, -0.55, 0.76]

export const project = ([x, y, z]: Vec3): [number, number] => [(x - y) * HW, (x + y) * HH - z * ZH]

/** Da dove si guarda la scena. Quella di sempre è l'isometria a caselle; un gioco può averne una sua. */
export type Camera = { project: (p: Vec3) => [number, number]; view: Vec3 }
const ISO: Camera = { project, view: VIEW }
export const pts = (ps: Vec3[], camera = ISO) => ps.map((p) => camera.project(p).join(',')).join(' ')
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vec3): Vec3 => {
  const n = Math.hypot(...a) || 1
  return [a[0] / n, a[1] / n, a[2] / n]
}

/**
 * Le facce di una scatola con gli spigoli numerati bx + 2·by + 4·bz:
 * sotto, sopra, verso x minore, verso x maggiore, verso y minore, verso y maggiore.
 */
const FACES = [
  [0, 1, 3, 2],
  [4, 5, 7, 6],
  [0, 2, 6, 4],
  [1, 3, 7, 5],
  [0, 1, 5, 4],
  [2, 3, 7, 6],
]

type SolidProps = {
  verts: Vec3[]
  color: string
  opacity?: number
  strokeWidth?: number
  /** La faccia dell'avatar, e su quali facce della scatola può stare: va sulla prima che si vede bene. */
  shape?: AvatarShape
  faces?: readonly number[]
  camera?: Camera
}

export function Solid({ verts, color, opacity, strokeWidth = 0.7, shape, faces = [], camera = ISO }: SolidProps) {
  const center = verts.reduce<Vec3>((c, v) => [c[0] + v[0] / 8, c[1] + v[1] / 8, c[2] + v[2] / 8], [0, 0, 0])
  const seen = FACES.flatMap((face, i) => {
    const p = face.map((n) => verts[n]!)
    let normal = unit(cross(sub(p[1]!, p[0]!), sub(p[3]!, p[0]!)))
    const mid = p.reduce<Vec3>((c, v) => [c[0] + v[0] / 4, c[1] + v[1] / 4, c[2] + v[2] / 4], [0, 0, 0])
    if (dot(normal, sub(mid, center)) < 0) normal = [-normal[0], -normal[1], -normal[2]]
    const facing = dot(normal, camera.view)
    return facing <= 0.001 ? [] : [{ i, p, facing, shade: Math.max(0, 0.8 - dot(normal, LIGHT)) * 0.2 }]
  })
  const front =
    shape && (faces.find((i) => seen.some((f) => f.i === i && f.facing > 0.35)) ?? faces.find((i) => seen.some((f) => f.i === i)))
  return (
    <g opacity={opacity}>
      {seen.map(({ i, p, shade }) => (
        <g key={i}>
          <polygon points={pts(p, camera)} fill={color} stroke={INK} strokeWidth={strokeWidth} strokeLinejoin="round" />
          <polygon points={pts(p, camera)} fill={INK} fillOpacity={shade} />
          {i === front && <Face corners={p} shape={shape!} camera={camera} />}
        </g>
      ))}
    </g>
  )
}

/**
 * La faccia dell'avatar stampata su un lato che si vede: il quadrato 100 × 100 del disegno
 * va sulla faccia della scatola, con il "su" verso lo spigolo più in alto sullo schermo.
 */
function Face({ corners, shape, camera }: { corners: Vec3[]; shape: AvatarShape; camera: Camera }) {
  const s = corners.map(camera.project)
  const edges = [
    [s[1]![0] - s[0]![0], s[1]![1] - s[0]![1]],
    [s[3]![0] - s[0]![0], s[3]![1] - s[0]![1]],
  ]
  // Il lato che scende di più sullo schermo fa da "giù"; l'altro, verso destra, da "destra".
  const downIndex = Math.abs(edges[0]![1]!) > Math.abs(edges[1]![1]!) ? 0 : 1
  let v = edges[downIndex]!
  let u = edges[1 - downIndex]!
  let origin: number[] = s[0]!
  if (v[1]! < 0) {
    origin = [origin[0]! + v[0]!, origin[1]! + v[1]!]
    v = [-v[0]!, -v[1]!]
  }
  if (u[0]! < 0) {
    origin = [origin[0]! + u[0]!, origin[1]! + u[1]!]
    u = [-u[0]!, -u[1]!]
  }
  const k = 0.01
  return (
    <g transform={`matrix(${u[0]! * k} ${u[1]! * k} ${v[0]! * k} ${v[1]! * k} ${origin[0]} ${origin[1]})`} className={css.face}>
      {faceOf(shape)}
    </g>
  )
}
