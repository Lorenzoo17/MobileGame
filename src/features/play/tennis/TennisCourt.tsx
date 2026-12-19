import { memo, type ReactNode, type Ref } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import {
  BALL_RADIUS,
  HALF_LENGTH,
  HALF_WIDTH,
  incoming,
  NET_HEIGHT,
  returned,
  type Ball,
  type Spot,
  type TennisData,
  type Touch,
} from '../../../../shared/tennis.ts'
import { Solid, type Camera, type Vec3 } from '../iso/Solid.tsx'
import css from './TennisCourt.module.css'

/*
 * Il campo da tennis della fiera, visto di sbieco e dall'alto come il Rullo e il Trenino, ma un po' più girato verso
 * chi gioca: su un telefono in verticale il campo va in su, e il proprio giocatore resta in basso, vicino al pollice.
 */

const UNIT = 10
const [COS, SIN] = [Math.cos(0.36), Math.sin(0.36)]
/** Quanto si guarda dall'alto: 1 sarebbe a picco. */
const TILT = 0.76
const RISE = Math.sqrt(1 - TILT ** 2)
export const COURT: Camera = {
  project: ([x, y, z]) => [(x * COS - y * SIN) * UNIT, ((x * SIN + y * COS) * TILT - z * RISE) * UNIT],
  view: [SIN * RISE, COS * RISE, TILT],
}
/** Uno spostamento sullo schermo (in unità del disegno) in passi sul campo. */
export function onGround(dx: number, dy: number): Spot {
  const [a, b] = [dx / UNIT, dy / (UNIT * TILT)]
  return [a * COS + b * SIN, b * COS - a * SIN]
}

const at = COURT.project
const points = (ps: Vec3[]) => ps.map((p) => at(p).join(',')).join(' ')
const flat = (x0: number, y0: number, x1: number, y1: number, z = 0) =>
  points([
    [x0, y0, z],
    [x1, y0, z],
    [x1, y1, z],
    [x0, y1, z],
  ])

/** La pedana intorno al campo. */
const EDGE = { x: HALF_WIDTH + 0.9, y: HALF_LENGTH + 1.2 }
const SLAB = 0.5
const corners = [
  at([-EDGE.x, -EDGE.y, 0]),
  at([EDGE.x, -EDGE.y, 0]),
  at([EDGE.x, EDGE.y, -SLAB]),
  at([-EDGE.x, EDGE.y, -SLAB]),
  at([-EDGE.x, EDGE.y, 0]),
]
const [LEFT, RIGHT] = [Math.min(...corners.map((c) => c[0])) - 1, Math.max(...corners.map((c) => c[0])) + 1]
const [TOP, BOTTOM] = [Math.min(...corners.map((c) => c[1])) - 12, Math.max(...corners.map((c) => c[1])) + 2]

const FULL = `${LEFT} ${TOP} ${RIGHT - LEFT} ${BOTTOM - TOP}`
/** Solo la metà di chi gioca, da vicino: per gli schemini. */
const NEAR = (() => {
  const [x, y] = at([0.2, 3, 0])
  return `${x - 46} ${y - 50} 92 92`
})()

const STRIPES = 8
const Ground = memo(function Ground() {
  const { x, y } = EDGE
  return (
    <>
      <polygon
        points={points([
          [x, -y, 0],
          [x, y, 0],
          [x, y, -SLAB],
          [x, -y, -SLAB],
        ])}
        className={css.side}
      />
      <polygon
        points={points([
          [-x, y, 0],
          [x, y, 0],
          [x, y, -SLAB],
          [-x, y, -SLAB],
        ])}
        className={css.front}
      />
      <polygon points={flat(-x, -y, x, y)} className={css.slab} />
      {Array.from({ length: STRIPES }, (_, i) => {
        const step = (2 * HALF_LENGTH) / STRIPES
        return (
          <polygon
            key={i}
            points={flat(-HALF_WIDTH, -HALF_LENGTH + i * step, HALF_WIDTH, -HALF_LENGTH + (i + 1) * step)}
            className={i % 2 ? css.fieldLight : css.field}
          />
        )
      })}
      {[-1, 1].map((s) => (
        <polygon key={s} points={flat(-HALF_WIDTH, s * 3 - 0.06, HALF_WIDTH, s * 3 + 0.06)} className={css.line} />
      ))}
      <polygon points={flat(-0.06, -3, 0.06, 3)} className={css.line} />
      <polygon points={flat(-HALF_WIDTH, -HALF_LENGTH, HALF_WIDTH, HALF_LENGTH)} className={css.border} />
      <polygon points={flat(-HALF_WIDTH - 0.3, 0, HALF_WIDTH + 0.5, 0.7)} className={css.shade} />
    </>
  )
})

const NET_X = HALF_WIDTH + 0.35
const Net = memo(function Net() {
  const line = (p: Vec3, q: Vec3, key: string) => {
    const [[x1, y1], [x2, y2]] = [at(p), at(q)]
    return <line key={key} x1={x1} y1={y1} x2={x2} y2={y2} className={css.mesh} />
  }
  const wall = (z0: number, z1: number) =>
    points([
      [-NET_X, 0, z0],
      [NET_X, 0, z0],
      [NET_X, 0, z1],
      [-NET_X, 0, z1],
    ])
  return (
    <>
      <polygon points={wall(0.05, NET_HEIGHT)} className={css.net} />
      {Array.from({ length: 17 }, (_, i) => {
        const x = -NET_X + ((i + 1) * 2 * NET_X) / 18
        return line([x, 0, 0.05], [x, 0, NET_HEIGHT], `v${i}`)
      })}
      {[0.3, 0.52].map((z) => line([-NET_X, 0, z], [NET_X, 0, z], `h${z}`))}
      <polygon points={wall(NET_HEIGHT - 0.2, NET_HEIGHT)} className={css.tape} />
      {[-NET_X, NET_X].map((x) => {
        const [x1, y1] = at([x, 0, 0])
        const [x2, y2] = at([x, 0, NET_HEIGHT + 0.12])
        const [bx, by] = at([x, 0, NET_HEIGHT + 0.22])
        return (
          <g key={x}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} className={css.postEdge} />
            <line x1={x1} y1={y1} x2={x2} y2={y2} className={css.post} />
            <circle cx={bx} cy={by} r={1.5} className={css.knob} />
          </g>
        )
      })}
    </>
  )
})

const box = (x: number, y: number, half: number, z0: number, z1: number): Vec3[] =>
  Array.from({ length: 8 }, (_, i) => [x + (i & 1 ? half : -half), y + (i & 2 ? half : -half), i & 4 ? z1 : z0] as Vec3)

/** La racchetta: swing va da 0 (ferma) a 1 (appena colpito); side è la mano. */
function Racket({ x, y, lift, side, swing }: { x: number; y: number; lift: number; side: 1 | -1; swing: number }) {
  const [cx, cy] = at([x + side * 0.46, y + 0.25, 0.5 + lift])
  return (
    <g transform={`translate(${cx} ${cy}) scale(${side} 1) rotate(${28 + swing * 72})`}>
      <line x1={0} y1={0} x2={0} y2={-5} className={css.grip} />
      <ellipse cx={0} cy={-9.2} rx={3.7} ry={4.7} className={css.racket} />
      <path d="M -3 -10.7 H 3 M -3.4 -8.2 H 3.4 M -1.2 -13.4 V -5 M 1.2 -13.4 V -5" className={css.strings} />
    </g>
  )
}

export type Player = {
  spot: Spot
  color: string
  shape: AvatarShape
  /** Quanto è appena passato dal colpo: 1 adesso, 0 fermo. */
  swing: number
  side: 1 | -1
  /** Quanto è staccato da terra, mentre corre o esulta. */
  lift: number
  hat?: boolean
}

function Block({ spot: [x, y], color, shape, swing, side, lift, hat = false }: Player) {
  const [cx, cy] = at([x, y, 0])
  const racket = <Racket x={x} y={y} lift={lift} side={side} swing={swing} />
  return (
    <>
      <ellipse cx={cx + 0.6} cy={cy + 0.5} rx={7} ry={4.4} className={css.shadow} opacity={0.3} />
      {side < 0 && racket}
      <Solid camera={COURT} verts={box(x, y, 0.46, 0.06 + lift, 1.28 + lift)} color={color} shape={shape} faces={[5]} strokeWidth={0.6} />
      {hat && (
        <>
          <Solid camera={COURT} verts={box(x, y, 0.5, 1.28 + lift, 1.4 + lift)} color="#ffffff" strokeWidth={0.5} />
          <Solid camera={COURT} verts={box(x, y, 0.36, 1.4 + lift, 1.66 + lift)} color="#e5484d" strokeWidth={0.5} />
        </>
      )}
      {side > 0 && racket}
    </>
  )
}

/** La pallina cade giù quando rotola oltre la pedana. */
function settled({ x, y, z }: Ball): Ball & { off: boolean } {
  const out = Math.max(0, Math.abs(x) - EDGE.x, Math.abs(y) - EDGE.y)
  return { x, y, z: z - 1.6 * out ** 2, off: out > 0 }
}

export type Scene = {
  ball: Ball
  /** Dov'era poco fa: la scia dei tiri veloci. */
  trail: Ball[]
  opponent: Spot
  /** Quale pallina è in gioco. */
  n: number
  /** Da quanti ms l'avversario ha colpito (negativo: non ancora). */
  sinceShot: number
  /** Da quanti ms la pallina ha rimbalzato di qua, e dove. */
  bounce: { ms: number; spot: Spot } | null
}

const smooth = (t: number) => {
  const c = Math.max(0, Math.min(1, t))
  return c * c * (3 - 2 * c)
}

/** Dov'è la pallina a un certo momento, con le palline prese fin lì. */
function ballAt({ shots }: TennisData, hits: readonly Touch[], t: number): { ball: Ball; n: number } {
  let n = 0
  while (n + 1 < shots.length && shots[n + 1]!.at <= t && hits[n]) n++
  const shot = shots[n]!
  const hit = hits[n]
  const next = shots[n + 1]
  if (hit && next && t >= hit[0]) return { ball: returned(incoming(shot, hit[0] - shot.at), hit[0], next, t), n }
  return { ball: incoming(shot, t - shot.at), n }
}

/** Tutto quello che si muove da solo, a un certo momento: la pallina e l'avversario. */
export function sceneAt(data: TennisData, hits: readonly Touch[], t: number): Scene {
  const { ball, n } = ballAt(data, hits, t)
  const shot = data.shots[n]!
  const hit = hits[n]
  const next = data.shots[n + 1]
  // Dopo il colpo l'avversario torna verso il centro; quando la pallina riparte corre dove arriverà.
  const home: Spot = [shot.from[0] * 0.35, -4.6]
  const back = smooth((t - shot.at - 120) / 650)
  let opponent: Spot = [shot.from[0] + (home[0] - shot.from[0]) * back, shot.from[1] + (home[1] - shot.from[1]) * back]
  if (hit && next && t >= hit[0]) {
    const gone = smooth((hit[0] - shot.at - 120) / 650)
    const start: Spot = [shot.from[0] + (home[0] - shot.from[0]) * gone, shot.from[1] + (home[1] - shot.from[1]) * gone]
    const run = smooth((t - hit[0]) / ((next.at - hit[0]) * 0.85))
    opponent = [start[0] + (next.from[0] - start[0]) * run, start[1] + (next.from[1] - start[1]) * run]
  }
  const bounced = t - shot.at - shot.fly
  return {
    ball,
    n,
    opponent,
    trail: [28, 56, 84].map((ms) => ballAt(data, hits, Math.max(0, t - ms)).ball),
    sinceShot: t - shot.at,
    bounce: bounced >= 0 && bounced < 320 && !(hit && hit[0] < shot.at + shot.fly) ? { ms: bounced, spot: shot.to } : null,
  }
}

type Props = {
  scene: Scene
  me: Player
  opponent: Pick<Player, 'color' | 'shape' | 'lift'>
  label: string
  svgRef?: Ref<SVGSVGElement>
  /** Da vicino, solo la propria metà. */
  near?: boolean
  /** Un cerchio che si allarga dove si è appena presa la pallina: il punto e da quanti ms. */
  hit?: { spot: Spot; ms: number } | null
}

const CHEER_MS = 380

export function TennisCourt({ scene, me, opponent, label, svgRef, hit, near = false }: Props) {
  const ball = settled(scene.ball)
  const [bx, by] = at([ball.x, ball.y, ball.z])
  const [sx, sy] = at([ball.x, ball.y, 0])
  const high = Math.min(1, Math.max(0, ball.z) / 4)
  const r = BALL_RADIUS * UNIT
  // Appena rimbalza si schiaccia un po'.
  const squash = scene.bounce && scene.bounce.ms < 90 ? 0.2 * (1 - scene.bounce.ms / 90) : 0
  const shadow = !ball.off && (
    <ellipse
      key="shadow"
      cx={sx}
      cy={sy}
      rx={r * (1.1 - 0.4 * high)}
      ry={r * TILT * (1.1 - 0.4 * high)}
      className={css.shadow}
      opacity={0.5 - 0.25 * high}
    />
  )
  const drawn = (
    <g key="ball">
      {scene.trail.map((b, i) => {
        const p = settled(b)
        const [x, y] = at([p.x, p.y, p.z])
        return <circle key={i} cx={x} cy={y} r={r * (0.85 - 0.2 * i)} className={css.trail} opacity={0.28 - 0.08 * i} />
      })}
      <g transform={`translate(${bx} ${by}) scale(${1 + squash} ${1 - squash})`}>
        <circle r={r} className={css.ball} />
        <path
          d={`M ${-r * 0.72} ${-r * 0.62} Q ${-r * 0.1} 0 ${-r * 0.72} ${r * 0.62} M ${r * 0.72} ${-r * 0.62} Q ${r * 0.1} 0 ${r * 0.72} ${r * 0.62}`}
          className={css.seam}
        />
        <circle cx={-r * 0.3} cy={-r * 0.45} r={r * 0.2} className={css.gloss} />
      </g>
    </g>
  )
  const depth = (x: number, y: number) => x * SIN + y * COS
  const rival = (
    <Block
      key="rival"
      spot={scene.opponent}
      side={1}
      swing={Math.max(0, 1 - Math.max(0, scene.sinceShot) / 260) * (scene.sinceShot >= 0 ? 1 : 0)}
      hat
      {...opponent}
    />
  )
  const mine = <Block key="me" {...me} />
  const sorted = (items: { y: number; node: ReactNode }[]) => items.sort((a, b) => a.y - b.y).map((i) => i.node)
  const ballDepth = depth(ball.x, ball.y)
  return (
    <svg ref={svgRef} viewBox={near ? NEAR : FULL} className={near ? css.near : css.svg} role="img" aria-label={label}>
      <Ground />
      {scene.bounce && <Ring spot={scene.bounce.spot} t={scene.bounce.ms / 320} />}
      {hit && hit.ms < CHEER_MS && <Ring spot={hit.spot} t={hit.ms / CHEER_MS} big />}
      {ball.y < 0 && shadow}
      {sorted([{ y: depth(...scene.opponent), node: rival }, ...(ball.y < 0 ? [{ y: ballDepth, node: drawn }] : [])])}
      <Net />
      {ball.y >= 0 && shadow}
      {sorted([{ y: depth(...me.spot), node: mine }, ...(ball.y >= 0 ? [{ y: ballDepth, node: drawn }] : [])])}
    </svg>
  )
}

function Ring({ spot: [x, y], t, big = false }: { spot: Spot; t: number; big?: boolean }) {
  const [cx, cy] = at([x, y, 0])
  const r = (big ? 6 : 3.5) + t * (big ? 9 : 5)
  return <ellipse cx={cx} cy={cy} rx={r} ry={r * TILT} className={big ? css.ringBig : css.ring} opacity={1 - t} />
}
