import { memo, type ReactNode, type Ref } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { allTiles, cellKey, tileAt, TOKEN_MOVES, type Cell, type TrainMap, type TrainState } from '../../../../shared/train.ts'
import { project, pts, Solid, type Vec3 } from '../iso/Solid.tsx'
import css from './TrainBoard.module.css'

/*
 * La mappa del trenino in isometria: caselle color crema come nel Rullo, e sopra le cose della fiera.
 * Prima si disegna il pavimento, poi gli oggetti e i vagoni, da quelli lontani a quelli vicini.
 */

const f2 = (n: number) => n.toFixed(2)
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
        const k = car.scale ?? 1
        return (
          <g key={along}>
            <circle cx={cx} cy={cy} r={1.75 * k} className={css.wheel} />
            <circle cx={cx} cy={cy} r={0.65 * k} className={css.hub} />
          </g>
        )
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

/** La locomotiva ha il colore e la faccia dell'avatar: davanti la caldaia con il fumaiolo, dietro la cabina con il tetto. */
function Loco({ car, color, shape }: { car: Car; color: string; shape?: AvatarShape }) {
  const [cos, sin] = [Math.cos(car.angle), Math.sin(car.angle)]
  const coming = cos + sin > 0
  const at = (along: number): Car => ({ ...car, x: car.x + along * cos, y: car.y + along * sin })
  const front = (
    <g key="caldaia">
      {/* La faccia sta solo davanti: quando il trenino se ne va di spalle non si vede. */}
      <Solid verts={turned(car, [-0.08, 0.38], 0.29, [0.2, 0.76])} color={color} shape={shape} faces={[3]} />
      <Solid verts={turned(at(0.17), [-0.07, 0.07], 0.07, [0.76, 0.94])} color="#4a3d8f" />
      <Solid verts={turned(at(0.17), [-0.11, 0.11], 0.11, [0.94, 1.06])} color="#ffd43b" />
    </g>
  )
  const cab = (
    <g key="cabina">
      <Solid verts={turned(car, [-0.4, -0.08], 0.31, [0.2, 0.94])} color={color} />
      <Solid verts={turned(car, [-0.46, -0.02], 0.36, [0.94, 1.05])} color="#fff4e0" />
    </g>
  )
  const bumper = <Solid key="paraurti" verts={turned(car, [0.38, 0.47], 0.3, [0.06, 0.24])} color="#ffd43b" />
  return (
    <>
      <Solid verts={turned(car, [-0.42, 0.42], 0.31, [0.06, 0.22])} color="#4a3d8f" />
      {coming ? [cab, front, bumper] : [bumper, front, cab]}
      <Wheels car={car} />
    </>
  )
}

/** Un vagone scoperto, con l'orlo chiaro: quelli agganciati con un gettone se lo portano dietro. */
function Wagon({ car, color, coin }: { car: Car; color: string; coin: boolean }) {
  const lid = (along: number, half: number) => {
    const v = turned(car, [-along, along], half, [0, 0.54])
    return pts([v[4]!, v[5]!, v[7]!, v[6]!])
  }
  return (
    <>
      <Solid verts={turned(car, [-0.47, 0.47], 0.07, [0.1, 0.18])} color="#4a3d8f" strokeWidth={0.5} />
      <Solid verts={turned(car, [-0.36, 0.36], 0.29, [0.14, 0.54])} color={color} />
      <polygon points={lid(0.36, 0.29)} className={css.lip} />
      <polygon points={lid(0.28, 0.21)} className={css.hold} />
      {coin && <Coin x={car.x} y={car.y} z={0.7} r={2.9 * (car.scale ?? 1)} />}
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
            {!wood && (
              <polygon
                points={pts([
                  [a + 0.09, c + 0.09, 0],
                  [b - 0.09, c + 0.09, 0],
                  [b - 0.09, d - 0.09, 0],
                  [a + 0.09, d - 0.09, 0],
                ])}
                className={css.bevel}
              />
            )}
            {wood &&
              [0.35, 0.65].map((f) => {
                const [x1, y1] = project([a, y + f, 0])
                const [x2, y2] = project([b, y + f, 0])
                return <line key={f} x1={x1} y1={y1} x2={x2} y2={y2} className={css.seam} />
              })}
            {wood &&
              [a + 0.1, b - 0.1].flatMap((nx) =>
                [0.2, 0.5, 0.8].map((f) => {
                  const [cx, cy] = project([nx, y + f, 0])
                  return <circle key={`${nx}${f}`} cx={cx} cy={cy} r={0.4} className={css.nail} />
                }),
              )}
          </g>
        )
      })}
    </>
  )
})

/** Una cassa di legno: su ogni fianco una cornice, e un'asse di traverso. */
const Crate = memo(function Crate({ x, y }: { x: number; y: number }) {
  const [a, b, c, d, h] = [x + 0.1, x + 0.9, y + 0.1, y + 0.9, 0.7]
  const t = 0.12
  /** Un fianco visibile: quello verso destra ha x fissa, quello verso sinistra y fissa. */
  const face = (at: (along: number, z: number) => Vec3, key: string) => {
    const [p, q, low, high] = [t, 0.8 - t, t, h - t]
    return (
      <g key={key}>
        <polygon points={pts([at(p, low), at(q, low), at(q, high), at(p, high)])} className={css.panel} />
        <polygon points={pts([at(p, low), at(p + 0.13, low), at(q, high), at(q - 0.13, high)])} className={css.plank} />
      </g>
    )
  }
  return (
    <>
      <Solid verts={box(a, c, 0, b, d, h)} color="#d79a5b" />
      {face((along, z) => [b, d - along, z], 'destra')}
      {face((along, z) => [a + along, d, z], 'sinistra')}
      {[0.27, 0.53].map((f) => {
        const [[x1, y1], [x2, y2]] = [project([a, c + f, h]), project([b, c + f, h])]
        return <line key={f} x1={x1} y1={y1} x2={x2} y2={y2} className={css.seam} />
      })}
    </>
  )
})

/** Il pulsante rosso, con il suo anello giallo; premuto si abbassa. */
const PushButton = memo(function PushButton({ x, y, down }: { x: number; y: number; down: boolean }) {
  const [cx, cy] = project([x + 0.5, y + 0.5, 0])
  const h = down ? 0.5 : 2.4
  return (
    <>
      <ellipse cx={cx} cy={cy + 0.5} rx={6.2} ry={3.1} className={css.buttonBase} />
      <ellipse cx={cx} cy={cy - 0.2} rx={6.2} ry={3.1} className={css.buttonRing} />
      <path d={`M ${cx - 4.4} ${cy - h} v ${h} a 4.4 2.2 0 0 0 8.8 0 v ${-h} Z`} className={css.buttonSide} />
      <ellipse cx={cx} cy={cy - h} rx={4.4} ry={2.2} className={css.buttonTop} />
      <path d={`M ${cx - 2.6} ${cy - h - 0.5} q 1.4 -1 3.2 -0.9`} className={css.buttonShine} />
    </>
  )
})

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

/** La bandiera a scacchi dell'arrivo, piantata nell'angolo in fondo della sua casella. */
const Flag = memo(function Flag({ x, y }: { x: number; y: number }) {
  const [px, py] = project([x + 0.14, y + 0.14, 0])
  // Il bordo di sopra ondeggia: quello di sotto fa la stessa onda.
  const wave = [0, 1, 0.6, -0.4, 0.4]
  const top = (i: number, row: number) => `${f2(px + i * 3.1)} ${f2(py - 19 + wave[i]! + row * 3.1)}`
  return (
    <>
      <path
        d={`M ${top(0, 0)} ${[1, 2, 3, 4].map((i) => `L ${top(i, 0)}`).join(' ')} ${[4, 3, 2, 1, 0].map((i) => `L ${top(i, 3)}`).join(' ')} Z`}
        className={css.cloth}
      />
      {[0, 1, 2].flatMap((row) =>
        [0, 1, 2, 3].map(
          (i) =>
            (row + i) % 2 === 0 && (
              <path
                key={`${row}${i}`}
                d={`M ${top(i, row)} L ${top(i + 1, row)} L ${top(i + 1, row + 1)} L ${top(i, row + 1)} Z`}
                className={css.check}
              />
            ),
        ),
      )}
      <line x1={px} y1={py} x2={px} y2={py - 20} className={css.pole} />
      <circle cx={px} cy={py - 20.6} r={1.3} className={css.knob} />
    </>
  )
})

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
