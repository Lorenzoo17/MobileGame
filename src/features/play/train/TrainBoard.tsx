import { memo, type ReactNode, type Ref } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { allTiles, cellKey, tileAt, TOKEN_MOVES, type Cell, type TrainMap, type TrainState } from '../../../../shared/train.ts'
import { project, pts, Solid, type Vec3 } from '../iso/Solid.tsx'
import css from './TrainBoard.module.css'

/*
 * La mappa del trenino in isometria: caselle color crema come nel Rullo, e sopra le cose della fiera.
 * Prima si disegna il pavimento, poi gli oggetti e i vagoni, da quelli lontani a quelli vicini.
 */

const SLAB = 0.42
const GAP = 0.05
const WAGONS = ['#ff8270', '#74ccff', '#ffd43b', '#c6ee52', '#ffa6d5', '#4be0b0']

/** Una scatola dritta, da un angolo all'altro. */
const box = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Vec3[] =>
  Array.from({ length: 8 }, (_, i) => [i & 1 ? x1 : x0, i & 2 ? y1 : y0, i & 4 ? z1 : z0] as Vec3)

/** Un vagone (o la locomotiva) a un certo punto della strada: il centro e verso dove guarda, in radianti. */
export type Car = { x: number; y: number; angle: number; scale?: number }

/** Verso dove guarda un pezzo del trenino: i vagoni verso quello davanti, la locomotiva lontano dal primo vagone. */
function angleOf(train: Cell[], i: number) {
  const [from, to] = i === 0 ? [train[1]!, train[0]!] : [train[i]!, train[i - 1]!]
  return Math.atan2(to[1] - from[1], to[0] - from[0])
}

/** Il trenino fermo, o a metà di una mossa: t va da 0 (before) a 1 (after). */
export function carsAt(before: TrainState, after: TrainState = before, t = 1): Car[] {
  return after.train.map((to, i) => {
    const from = before.train[i]
    const end = angleOf(after.train, i)
    // Il vagone appena agganciato spunta dov'era la coda.
    if (!from) return { x: to[0] + 0.5, y: to[1] + 0.5, angle: end, scale: t }
    const start = angleOf(before.train, i)
    const turn = Math.atan2(Math.sin(end - start), Math.cos(end - start))
    return { x: from[0] + (to[0] - from[0]) * t + 0.5, y: from[1] + (to[1] - from[1]) * t + 0.5, angle: start + turn * t }
  })
}

/** Una scatola girata intorno al centro del vagone; along e across sono misurati nel verso di marcia. */
function turned({ x, y, angle, scale = 1 }: Car, [a0, a1]: [number, number], half: number, [z0, z1]: [number, number]): Vec3[] {
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  return Array.from({ length: 8 }, (_, i) => {
    const along = (i & 1 ? a1 : a0) * scale
    const across = (i & 2 ? half : -half) * scale
    return [x + along * cos - across * sin, y + along * sin + across * cos, (i & 4 ? z1 : z0) * scale] as Vec3
  })
}

/** Le ruote sul fianco che si vede. */
function Wheels({ car }: { car: Car }) {
  const [cos, sin] = [Math.cos(car.angle), Math.sin(car.angle)]
  const side = cos - sin >= 0 ? 1 : -1
  return (
    <>
      {[-0.22, 0.22].map((along) => {
        const [cx, cy] = project([car.x + along * cos - side * 0.31 * sin, car.y + along * sin + side * 0.31 * cos, 0.13])
        return <circle key={along} cx={cx} cy={cy} r={1.35 * (car.scale ?? 1)} className={css.wheel} />
      })}
    </>
  )
}

/** Un gettone d'oro con le mosse che dà. */
function Coin({ x, y, z, r, text }: { x: number; y: number; z: number; r: number; text?: string }) {
  const [cx, cy] = project([x, y, z])
  return (
    <g>
      <circle cx={cx + 0.5} cy={cy + 0.5} r={r} className={css.coinEdge} />
      <circle cx={cx} cy={cy} r={r} className={css.coin} />
      <circle cx={cx} cy={cy} r={r * 0.78} className={css.coinRing} />
      {text && (
        <text x={cx} y={cy + r * 0.36} fontSize={r * 1.05} className={css.coinText}>
          {text}
        </text>
      )}
    </g>
  )
}

/** La locomotiva ha il colore e la faccia dell'avatar; il fumaiolo sta davanti. */
function Loco({ car, color, shape }: { car: Car; color: string; shape?: AvatarShape }) {
  const [cos, sin] = [Math.cos(car.angle), Math.sin(car.angle)]
  // La faccia sta davanti; quando il trenino se ne va di spalle, sul fianco che si vede.
  const side = cos - sin >= 0 ? 5 : 4
  return (
    <>
      <Solid verts={turned(car, [-0.4, 0.42], 0.31, [0.06, 0.22])} color="#4a3d8f" />
      <Solid verts={turned(car, [-0.36, 0.36], 0.31, [0.2, 0.84])} color={color} shape={shape} faces={[3, side]} />
      <Solid verts={turned({ ...car, x: car.x + 0.16 * cos, y: car.y + 0.16 * sin }, [-0.09, 0.09], 0.09, [0.84, 1.08])} color="#4a3d8f" />
      <Wheels car={car} />
    </>
  )
}

/** Un vagone scoperto: quelli agganciati con un gettone se lo portano dietro. */
function Wagon({ car, color, coin }: { car: Car; color: string; coin: boolean }) {
  return (
    <>
      <Solid verts={turned(car, [-0.46, 0.46], 0.07, [0.1, 0.18])} color="#4a3d8f" strokeWidth={0.5} />
      <Solid verts={turned(car, [-0.36, 0.36], 0.28, [0.14, 0.5])} color={color} />
      {coin && <Coin x={car.x} y={car.y} z={0.68} r={2.5 * (car.scale ?? 1)} />}
      <Wheels car={car} />
    </>
  )
}

/** Il pavimento: si ridisegna solo quando cambia qualcosa, non a ogni fotogramma del trenino. */
const Floor = memo(function Floor({ map, fallen }: { map: TrainMap; fallen: ReadonlySet<string> }) {
  const tiles = allTiles(map).sort((a, b) => a.x + a.y - (b.x + b.y))
  return (
    <>
      {tiles.map(({ x, y, tile }) => {
        const [a, b, c, d] = [x + GAP, x + 1 - GAP, y + GAP, y + 1 - GAP]
        const wood = tile === 'w'
        const top = wood ? '#d79a5b' : tile === 'f' ? '#ffd43b' : (x + y) % 2 ? '#fbf1dc' : '#f3e4c4'
        const side = wood ? '#a86b3c' : tile === 'f' ? '#d9a514' : '#d8bf94'
        // Le assi sono sottili e staccate: si vedono i fianchi anche fra due vicine.
        const slab = wood ? 0.16 : SLAB
        const bare = (nx: number, ny: number) => tileAt(map, nx, ny) === '.' || tileAt(map, nx, ny) === 'w' || fallen.has(cellKey(nx, ny))
        return (
          <g key={`${x},${y}`} className={fallen.has(cellKey(x, y)) ? css.falling : undefined}>
            {(wood || bare(x + 1, y)) && (
              <polygon
                points={pts([
                  [b, c, 0],
                  [b, d, 0],
                  [b, d, -slab],
                  [b, c, -slab],
                ])}
                fill={side}
                className={css.edge}
              />
            )}
            {(wood || bare(x, y + 1)) && (
              <polygon
                points={pts([
                  [a, d, 0],
                  [b, d, 0],
                  [b, d, -slab],
                  [a, d, -slab],
                ])}
                fill={side}
                fillOpacity={0.88}
                className={css.edge}
              />
            )}
            <polygon
              points={pts([
                [a, c, 0],
                [b, c, 0],
                [b, d, 0],
                [a, d, 0],
              ])}
              fill={top}
              className={css.edge}
            />
            {wood &&
              [0.35, 0.65].map((f) => {
                const [x1, y1] = project([a, y + f, 0])
                const [x2, y2] = project([b, y + f, 0])
                return <line key={f} x1={x1} y1={y1} x2={x2} y2={y2} className={css.seam} />
              })}
          </g>
        )
      })}
    </>
  )
})

/** Una cassa di legno con le sue assi. */
function Crate({ x, y }: { x: number; y: number }) {
  const line = (p: Vec3, q: Vec3) => {
    const [[x1, y1], [x2, y2]] = [project(p), project(q)]
    return <line x1={x1} y1={y1} x2={x2} y2={y2} className={css.seam} />
  }
  const [a, b, c, d, h] = [x + 0.12, x + 0.88, y + 0.12, y + 0.88, 0.62]
  return (
    <>
      <Solid verts={box(a, c, 0, b, d, h)} color="#c98a4b" />
      {line([b, c, h], [b, d, 0])}
      {line([b, c, 0], [b, d, h])}
      {line([a, d, h], [b, d, 0])}
      {line([a, d, 0], [b, d, h])}
    </>
  )
}

/** Il pulsante rosso; premuto si abbassa. */
function PushButton({ x, y, down }: { x: number; y: number; down: boolean }) {
  const [cx, cy] = project([x + 0.5, y + 0.5, 0])
  const h = down ? 0.4 : 1.8
  return (
    <>
      <ellipse cx={cx} cy={cy} rx={5} ry={2.5} className={css.buttonBase} />
      <path d={`M ${cx - 3.6} ${cy - h} v ${h} a 3.6 1.8 0 0 0 7.2 0 v ${-h} Z`} className={css.buttonSide} />
      <ellipse cx={cx} cy={cy - h} rx={3.6} ry={1.8} className={css.buttonTop} />
    </>
  )
}

/** La sbarra a strisce di traverso al passaggio; aperta, restano i due paletti con la luce verde. */
function gateParts(map: TrainMap, x: number, y: number, open: boolean): { at: number; node: ReactNode }[] {
  const walk = (nx: number, ny: number) => !'.x'.includes(tileAt(map, nx, ny))
  const alongX = walk(x - 1, y) && walk(x + 1, y)
  const spot = (f: number): [number, number] => (alongX ? [x + 0.5, y + f] : [x + f, y + 0.5])
  const post = (f: number) => {
    const [px, py] = spot(f)
    const [cx, cy] = project([px, py, 0.92])
    return {
      at: px + py,
      node: (
        <g key={`p${f}`}>
          <Solid verts={box(px - 0.07, py - 0.07, 0, px + 0.07, py + 0.07, 0.8)} color="#4a3d8f" strokeWidth={0.5} />
          <circle cx={cx} cy={cy} r={1.4} className={open ? css.green : css.red} />
        </g>
      ),
    }
  }
  const bars = Array.from({ length: 5 }, (_, i) => {
    const [f0, f1] = [0.14 + i * 0.144, 0.14 + (i + 1) * 0.144]
    const [[ax, ay], [bx, by]] = [spot(f0), spot(f1)]
    const t = 0.05
    const verts = alongX ? box(ax - t, ay, 0.32, bx + t, by, 0.6) : box(ax, ay - t, 0.32, bx, by + t, 0.6)
    return <Solid key={i} verts={verts} color={i % 2 ? '#ffffff' : '#e5484d'} strokeWidth={0.4} />
  })
  return [post(0.07), ...(open ? [] : [{ at: x + y + 1, node: <g key="bar">{bars}</g> }]), post(0.93)]
}

/** La bandiera dell'arrivo, piantata nell'angolo in fondo della sua casella. */
function Flag({ x, y }: { x: number; y: number }) {
  const [px, py] = project([x + 0.14, y + 0.14, 0])
  return (
    <>
      <line x1={px} y1={py} x2={px} y2={py - 19} className={css.pole} />
      <path d={`M ${px} ${py - 19} l 10 2.8 l -10 3.6 Z`} className={css.pennant} />
      <circle cx={px} cy={py - 19.4} r={1.1} className={css.knob} />
    </>
  )
}

/** Il riquadro della mappa, con il posto per la bandiera. Le mappe piccole non si ingrandiscono oltre least. */
export function mapBox(map: TrainMap, least = 96) {
  const corners = allTiles(map).flatMap(({ x, y, tile }) => [
    project([x, y, tile === 'f' ? 1.9 : 1]),
    project([x + 1, y + 1, -SLAB]),
    project([x, y + 1, 0]),
    project([x + 1, y, 0]),
  ])
  const xs = corners.map((c) => c[0])
  const ys = corners.map((c) => c[1])
  const [x0, y0, x1, y1] = [Math.min(...xs) - 3, Math.min(...ys) - 2, Math.max(...xs) + 3, Math.max(...ys) + 3]
  const width = Math.max(least, x1 - x0)
  return `${(x0 + x1 - width) / 2} ${y0} ${width} ${y1 - y0}`
}

type Props = {
  map: TrainMap
  state: TrainState
  /** Il trenino in movimento; se manca, sta fermo dov'è. */
  cars?: Car[]
  color: string
  shape?: AvatarShape
  label: string
  svgRef?: Ref<SVGSVGElement>
  /** Le mappe piccole non si ingrandiscono oltre questa larghezza (in unità del disegno). */
  least?: number
  /** Le frecce delle mosse possibili, sdraiate sul pavimento. */
  arrows?: ReactNode
  /** Dà un colpetto al trenino che ha provato ad andare dove non si può. */
  bump?: number
}

export function TrainBoard({ map, state, cars = carsAt(state), color, shape, label, svgRef, least, bump = 0, arrows }: Props) {
  const palette = WAGONS.filter((c) => c !== color)
  const things: { at: number; node: ReactNode }[] = []
  for (const { x, y, tile } of allTiles(map)) {
    const at = x + y + 1
    const id = cellKey(x, y)
    if (tile === 'x') things.push({ at, node: <Crate key={id} x={x} y={y} /> })
    // Le cose basse stanno sotto il trenino che ci passa sopra.
    if (tile === 'b') things.push({ at: at - 0.9, node: <PushButton key={id} x={x} y={y} down={state.open} /> })
    if (tile === 'f') things.push({ at: at - 0.8, node: <Flag key={id} x={x} y={y} /> })
    if (tile === 'g') things.push(...gateParts(map, x, y, state.open))
    if (tile === 'o' && !state.taken.has(id))
      things.push({
        at,
        node: (
          <g key={id}>
            <ellipse
              cx={project([x + 0.5, y + 0.5, 0])[0]}
              cy={project([x + 0.5, y + 0.5, 0])[1]}
              rx={3.4}
              ry={1.7}
              className={css.shade}
            />
            <g className={css.bob} style={{ animationDelay: `${-((x * 7 + y * 3) % 5) * 0.3}s` }}>
              <Coin x={x + 0.5} y={y + 0.5} z={0.52} r={4.2} text={`+${TOKEN_MOVES}`} />
            </g>
          </g>
        ),
      })
  }
  cars.forEach((car, i) =>
    things.push({
      at: car.x + car.y + 0.02,
      node: (
        <g key={`car${i}`}>
          {i === 0 ? (
            <Loco car={car} color={color} shape={shape} />
          ) : (
            <Wagon car={car} color={palette[(i - 1) % palette.length]!} coin={i > 1} />
          )}
        </g>
      ),
    }),
  )
  return (
    <svg ref={svgRef} viewBox={mapBox(map, least)} className={css.svg} role="img" aria-label={label}>
      <Floor map={map} fallen={state.fallen} />
      {arrows}
      <g key={bump} className={bump ? css.bump : undefined}>
        {things.sort((a, b) => a.at - b.at).map((t) => t.node)}
      </g>
    </svg>
  )
}
