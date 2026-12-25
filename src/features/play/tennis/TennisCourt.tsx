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
import { Buddy } from '../fair/Buddy.tsx'
import css from './TennisCourt.module.css'

/*
 * Il campo da tennis della fiera, disegnato in prospettiva: si guarda dal fondo e dall'alto, quindi l'altra metà è più
 * piccola e la pallina cresce quando sale. L'ombra resta a terra, proprio sotto la pallina: dice dove cadrà.
 */

const UNIT = 10
/** La pedana intorno al campo: il suo bordo vicino sta in fondo al disegno, a zero. */
const EDGE = { x: HALF_WIDTH + 0.85, y: HALF_LENGTH + 1.2 }
/** Da quanto lontano si guarda, in passi: più è vicino, più il fondo si stringe. */
const EYE = 58
/** Quanto si allunga il terreno e quanto si vedono le altezze. */
const GROUND = 0.96
const RISE = 0.58

type Point = [x: number, y: number, z: number]
/** Quanto è grande quello che sta a questa y: 1 sul bordo vicino, meno in fondo. */
const sizeAt = (y: number) => EYE / (EYE + EDGE.y - y)
const at = ([x, y, z]: Point): [number, number] => {
  const k = sizeAt(y)
  return [x * UNIT * k, ((y - EDGE.y) * GROUND - z * RISE) * UNIT * k]
}
/** Il punto del campo spostato di tanto sullo schermo (in unità del disegno). */
export function pushed([x, y]: Spot, dx: number, dy: number): Spot {
  const [px, py] = at([x, y, 0])
  const down = (py + dy) / (UNIT * GROUND)
  const gone = (down * EYE) / (EYE + down)
  return [(px + dx) / (UNIT * sizeAt(EDGE.y + gone)), EDGE.y + gone]
}

const points = (ps: Point[]) =>
  ps
    .map((p) =>
      at(p)
        .map((n) => n.toFixed(2))
        .join(),
    )
    .join(' ')
const flat = (x0: number, y0: number, x1: number, y1: number) =>
  points([
    [x0, y0, 0],
    [x1, y0, 0],
    [x1, y1, 0],
    [x0, y1, 0],
  ])

const SKIRT = 5.4
const [WIDE, HIGH] = [EDGE.x * UNIT, -at([0, -EDGE.y, 0])[1]]
const FULL = `${-WIDE - 2.5} ${-HIGH - 10} ${WIDE * 2 + 5} ${HIGH + SKIRT + 12}`
/** Solo la metà di chi gioca, da vicino: per gli schemini. */
const NEAR = (() => {
  const [x, y] = at([0.2, 3, 0])
  return `${x - 43} ${y - 47} 86 86`
})()

const STRIPES = 8
const FLOUNCES = 13
const Ground = memo(function Ground() {
  const { x, y } = EDGE
  const pleat = (WIDE * 2) / FLOUNCES
  return (
    <>
      <ellipse cx={0} cy={SKIRT} rx={WIDE + 1} ry={3} className={css.under} />
      {/* La balza a strisce, come quella dei tendoni. */}
      {Array.from({ length: FLOUNCES }, (_, i) => (
        <path
          key={i}
          d={`M ${-WIDE + i * pleat} -1 h ${pleat} V ${SKIRT - 2} a ${pleat / 2} 2.4 0 0 1 ${-pleat} 0 Z`}
          className={i % 2 ? css.cream : css.red}
        />
      ))}
      <polygon points={flat(-x, -y, x, y)} className={css.rim} />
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
      {[-3, 3].map((s) => (
        <polygon key={s} points={flat(-HALF_WIDTH, s - 0.07, HALF_WIDTH, s + 0.07)} className={css.line} />
      ))}
      <polygon points={flat(-0.07, -3, 0.07, 3)} className={css.line} />
      <polygon points={flat(-HALF_WIDTH, -HALF_LENGTH, HALF_WIDTH, HALF_LENGTH)} className={css.border} />
      <polygon points={flat(-HALF_WIDTH + 0.09, -HALF_LENGTH + 0.09, HALF_WIDTH - 0.09, HALF_LENGTH - 0.09)} className={css.edgeLine} />
      <polygon points={flat(-HALF_WIDTH - 0.3, 0, HALF_WIDTH + 0.5, 0.6)} className={css.shade} />
    </>
  )
})

const NET_X = HALF_WIDTH + 0.4
const Net = memo(function Net() {
  const [left, base] = at([-NET_X, 0, 0])
  const top = at([0, 0, NET_HEIGHT])[1]
  const tall = base - top
  const [cols, rows] = [22, 3]
  const mesh = [
    ...Array.from(
      { length: cols - 1 },
      (_, i) => `M ${(left + ((i + 1) * -2 * left) / cols).toFixed(2)} ${top.toFixed(2)} V ${(base - 0.4).toFixed(2)}`,
    ),
    ...Array.from(
      { length: rows },
      (_, i) => `M ${left.toFixed(2)} ${(top + ((i + 1) * tall) / (rows + 0.4)).toFixed(2)} H ${(-left).toFixed(2)}`,
    ),
  ].join(' ')
  return (
    <>
      <rect x={left} y={top} width={-2 * left} height={tall - 0.4} className={css.net} />
      <path d={mesh} className={css.mesh} />
      <path d={`M ${left} ${top} H ${-left}`} className={css.tapeEdge} />
      <path d={`M ${left} ${top} H ${-left}`} className={css.tape} />
      <rect x={-0.9} y={top} width={1.8} height={tall - 0.4} className={css.strap} />
      {[left, -left].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={base} rx={2.4} ry={1.3} className={css.foot} />
          <path d={`M ${x} ${base} V ${top - 1}`} className={css.postEdge} />
          <path d={`M ${x} ${base} V ${top - 1}`} className={css.post} />
          <circle cx={x} cy={top - 2} r={1.7} className={css.knob} />
        </g>
      ))}
    </>
  )
})

/** La racchetta, con la mano nell'origine: swing va da 0 (ferma) a 1 (appena colpito). */
const Racket = ({ color, swing }: { color: string; swing: number }) => (
  <g transform={`rotate(${24 + swing * 84}) scale(${1 + swing * 0.12})`}>
    <path d="M 0 1.6 V -4.4" className={css.gripEdge} />
    <path d="M 0 -1.6 V -4.8" className={css.throat} />
    <path d="M 0 1.4 V -1.4" className={css.grip} />
    <ellipse cx={0} cy={-9.4} rx={4} ry={5} className={css.strings} />
    <path d="M -3.6 -11 H 3.6 M -3.9 -8.4 H 3.9 M -1.4 -14 V -4.8 M 1.4 -14 V -4.8" className={css.string} />
    <ellipse cx={0} cy={-9.4} rx={4} ry={5} className={css.frameEdge} />
    <ellipse cx={0} cy={-9.4} rx={4} ry={5} className={css.frame} />
    <circle r={1.7} fill={color} className={css.hand} />
  </g>
)

const BODY = 13.6
export type Player = {
  spot: Spot
  color: string
  shape: AvatarShape
  /** Quanto è appena passato dal colpo: 1 adesso, 0 fermo. */
  swing: number
  side: 1 | -1
  /** Quanto è staccato da terra, mentre corre o esulta. */
  lift: number
  /** Il cappellino dell'avversario. */
  hat?: boolean
}

function Figure({ spot: [x, y], color, shape, swing, side, lift, hat = false }: Player) {
  const [cx, cy] = at([x, y, 0])
  const up = lift * UNIT
  const racket = (
    <g transform={`translate(${side * 7} ${-6 - up}) scale(${side} 1)`}>
      <Racket color={color} swing={swing} />
    </g>
  )
  return (
    <g transform={`translate(${cx.toFixed(2)} ${cy.toFixed(2)}) scale(${sizeAt(y).toFixed(3)})`}>
      <ellipse cx={0.8} cy={0.4} rx={7.6 - up * 0.4} ry={3.1 - up * 0.2} className={css.shadow} opacity={0.32} />
      {side < 0 && racket}
      {/* I piedi: quando corre se ne alza uno alla volta. */}
      {[-2.6, 2.6].map((foot) => (
        <ellipse key={foot} cx={foot} cy={-0.6 - up} rx={2.2} ry={1.5} fill={color} className={css.shoe} />
      ))}
      {/* Mentre colpisce si piega verso la pallina. */}
      <g transform={`translate(0 ${-7.8 - up * 1.3}) rotate(${side * swing * 12})`}>
        <Buddy color={color} shape={shape} size={BODY} />
        {hat && (
          <g transform="translate(0 -4.8)">
            <path d="M -5.6 0 C -5.4 -6.4 5.4 -6.4 5.6 0 Z" className={css.cap} />
            <path d="M -1.9 -0.4 C -1.7 -4.6 1.7 -4.6 1.9 -0.4 Z" className={css.capMiddle} />
            <path d="M -6.6 0.3 Q 0 3 6.6 0.3 Q 6.6 -1.4 5.4 -1.4 H -5.4 Q -6.6 -1.4 -6.6 0.3 Z" className={css.brim} />
            <circle cy={-5} r={1} className={css.brim} />
          </g>
        )}
      </g>
      {side > 0 && racket}
    </g>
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
/** Quanto cresce la pallina per ogni passo di altezza: si avvicina a chi guarda. */
const LOOM = 0.11

export function TennisCourt({ scene, me, opponent, label, svgRef, hit, near = false }: Props) {
  const ball = settled(scene.ball)
  const [bx, by] = at([ball.x, ball.y, ball.z + BALL_RADIUS * 0.6])
  const [sx, sy] = at([ball.x, ball.y, 0])
  const high = Math.min(1, Math.max(0, ball.z) / 4)
  const flatR = BALL_RADIUS * UNIT * sizeAt(ball.y)
  const r = flatR * (1 + LOOM * Math.max(0, ball.z))
  // Appena rimbalza si schiaccia un po'.
  const squash = scene.bounce && scene.bounce.ms < 90 ? 0.22 * (1 - scene.bounce.ms / 90) : 0
  // Più la pallina è alta, più l'ombra è larga e leggera; il puntino scuro al centro resta preciso.
  const shadow = !ball.off && (
    <g key="shadow" transform={`translate(${sx} ${sy}) scale(1 0.62)`} className={css.shadow}>
      <circle r={flatR * (1 + 0.45 * high)} opacity={0.34 - 0.16 * high} />
      <circle r={flatR * (0.85 - 0.35 * high)} opacity={0.42} />
    </g>
  )
  const drawn = (
    <g key="ball">
      {scene.trail.map((b, i) => {
        const p = settled(b)
        const [x, y] = at([p.x, p.y, p.z + BALL_RADIUS * 0.6])
        return <circle key={i} cx={x} cy={y} r={r * (0.85 - 0.2 * i)} className={css.trail} opacity={0.34 - 0.1 * i} />
      })}
      <g
        transform={`translate(${bx} ${by}) scale(${(r / 10) * (1 + squash)} ${(r / 10) * (1 - squash)}) rotate(${(ball.x * 40 + ball.y * 55) % 360})`}
      >
        <circle r={10} className={css.ball} />
        <path d="M -8.2 -5.4 Q -1.6 0 -8.2 5.4 M 8.2 -5.4 Q 1.6 0 8.2 5.4" className={css.seam} />
      </g>
      <circle cx={bx - r * 0.34} cy={by - r * 0.42} r={r * 0.2} className={css.gloss} />
    </g>
  )
  const rival = (
    <Figure
      key="rival"
      spot={scene.opponent}
      side={1}
      swing={scene.sinceShot >= 0 ? Math.max(0, 1 - scene.sinceShot / 260) : 0}
      hat
      {...opponent}
    />
  )
  const mine = <Figure key="me" {...me} />
  const sorted = (items: { y: number; node: ReactNode }[]) => items.sort((a, b) => a.y - b.y).map((i) => i.node)
  return (
    <svg ref={svgRef} viewBox={near ? NEAR : FULL} className={near ? css.near : css.svg} role="img" aria-label={label}>
      <Ground />
      {scene.bounce && <Ring spot={scene.bounce.spot} t={scene.bounce.ms / 320} />}
      {hit && hit.ms < CHEER_MS && <Ring spot={hit.spot} t={hit.ms / CHEER_MS} big />}
      {ball.y < 0 && shadow}
      {sorted([{ y: scene.opponent[1], node: rival }, ...(ball.y < 0 ? [{ y: ball.y, node: drawn }] : [])])}
      <Net />
      {ball.y >= 0 && shadow}
      {sorted([{ y: me.spot[1], node: mine }, ...(ball.y >= 0 ? [{ y: ball.y, node: drawn }] : [])])}
    </svg>
  )
}

function Ring({ spot: [x, y], t, big = false }: { spot: Spot; t: number; big?: boolean }) {
  const [cx, cy] = at([x, y, 0])
  const r = ((big ? 6 : 4) + t * (big ? 9 : 5)) * sizeAt(y)
  return <ellipse cx={cx} cy={cy} rx={r} ry={r * 0.7} className={big ? css.ringBig : css.ring} opacity={1 - t} />
}
