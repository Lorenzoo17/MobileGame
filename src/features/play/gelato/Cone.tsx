import { memo } from 'react'
import { INGREDIENTS, type Ingredient } from '../../../../shared/gelato.ts'
import { INK } from '../iso/Solid.tsx'

/*
 * Il gelato, uguale dappertutto: nella nuvoletta di chi lo chiede, in mano a chi lo fa, nelle vaschette.
 * Ogni gusto ha un colore e anche un segno suo, per chi i colori li distingue poco.
 */

export const INGREDIENT_NAME: Record<Ingredient, string> = {
  fragola: 'Fragola',
  cioccolato: 'Cioccolato',
  limone: 'Limone',
  pistacchio: 'Pistacchio',
  mirtillo: 'Mirtillo',
  stracciatella: 'Stracciatella',
  panna: 'Panna',
  ciliegia: 'Ciliegina',
}
export const orderText = (order: number[]) => order.map((i) => INGREDIENT_NAME[INGREDIENTS[i]!].toLowerCase()).join(', ')

const FILL: Record<Ingredient, string> = {
  fragola: '#ff8fb8',
  cioccolato: '#8a5433',
  limone: '#ffe14d',
  pistacchio: '#9bd469',
  mirtillo: '#8672ea',
  stracciatella: '#fff3dc',
  panna: '#ffffff',
  ciliegia: '#e5344d',
}
const line = { stroke: INK, strokeWidth: 2.4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const

/** Il segno di ogni gusto: semini, onda, spicchio, granella, bacche, scaglie. */
function Mark({ kind }: { kind: Ingredient }) {
  if (kind === 'fragola')
    return (
      <g fill="#c22f5e">
        {[
          [-8, -9],
          [0, -4],
          [8, -10],
          [1, -13],
        ].map(([x, y]) => (
          <ellipse key={x} cx={x} cy={y} rx={1.3} ry={2} />
        ))}
      </g>
    )
  if (kind === 'cioccolato')
    return <path d="M -10 -8 q 5 -6 10 0 t 10 0" fill="none" stroke="#5a3219" strokeWidth={2.6} strokeLinecap="round" />
  if (kind === 'limone')
    return (
      <g fill="none" stroke="#d99c00" strokeWidth={1.8} strokeLinecap="round">
        <path d="M -7 -6 A 7 7 0 0 1 7 -6 Z M 0 -6 V -13 M 0 -6 L -5 -11 M 0 -6 L 5 -11" strokeLinejoin="round" />
      </g>
    )
  if (kind === 'pistacchio')
    return (
      <g fill="#4c7f27">
        <path d="M -9 -6 l 4 -4 l 2 3 Z M 1 -12 l 5 1 l -3 3 Z M 6 -4 l 4 -3 l 1 4 Z M -3 -3 l 3 -2 l 1 3 Z" />
      </g>
    )
  if (kind === 'mirtillo')
    return (
      <g fill="#443099">
        <circle cx={-6} cy={-6} r={2.8} />
        <circle cx={1} cy={-11} r={2.8} />
        <circle cx={7} cy={-5} r={2.8} />
      </g>
    )
  if (kind === 'stracciatella')
    return (
      <path
        d="M -10 -7 l 5 -2 M -3 -12 l 5 1 M 5 -9 l 5 2 M -2 -4 l 5 -1"
        fill="none"
        stroke="#4a2c1a"
        strokeWidth={2.6}
        strokeLinecap="round"
      />
    )
  return null
}

/** Un ingrediente con lo zero in basso al centro, largo circa 40. */
export function Piece({ kind }: { kind: Ingredient }) {
  if (kind === 'panna')
    return (
      <g fill={FILL.panna} {...line}>
        <rect x={-17} y={-9} width={34} height={11} rx={5.5} />
        <rect x={-12} y={-17} width={24} height={10} rx={5} />
        <path d="M -7 -15 Q -5 -23 3 -26 Q 2 -21 7 -15 Z" />
      </g>
    )
  if (kind === 'ciliegia')
    return (
      <g {...line}>
        <path d="M 0 -13 Q 2 -22 10 -24" fill="none" stroke="#3f7a2a" strokeWidth={3} />
        <circle cx={0} cy={-6} r={8} fill={FILL.ciliegia} />
        <path d="M -4 -8 q 1 -3 4 -3" fill="none" stroke="#ffb3bf" strokeWidth={2} />
      </g>
    )
  return (
    <g>
      <path d="M -17 -2 A 17 17 0 1 1 17 -2 Q 18 3 13 2 Q 10 5 6 2 Q 2 5 -3 2 Q -7 5 -11 2 Q -18 4 -17 -2 Z" fill={FILL[kind]} {...line} />
      <path d="M -12 -9 Q -10 -15 -5 -16.5" fill="none" stroke="#ffffff" strokeOpacity={0.75} strokeWidth={2.6} strokeLinecap="round" />
      <Mark kind={kind} />
    </g>
  )
}

/** Quanto sale il gelato con ogni ingrediente, in unità del disegno. */
const RISE: Record<Ingredient, number> = {
  fragola: 17,
  cioccolato: 17,
  limone: 17,
  pistacchio: 17,
  mirtillo: 17,
  stracciatella: 17,
  panna: 22,
  ciliegia: 14,
}
const CONE = 38

/** Il cono con gli ingredienti, la punta a (0, 0). */
export function ConePieces({ order }: { order: number[] }) {
  let y = -CONE + 2
  return (
    <>
      <path d={`M -16 ${-CONE} L 16 ${-CONE} L 2.5 -1 Q 0 1.5 -2.5 -1 Z`} fill="#f0b05f" {...line} />
      <path
        d="M -11 -32 L 5 -8 M -2 -36 L 8 -20 M 11 -32 L -5 -8 M 2 -36 L -8 -20"
        stroke="#bf7a2c"
        strokeWidth={1.8}
        strokeLinecap="round"
      />
      <rect x={-18} y={-CONE - 3} width={36} height={7} rx={3.5} fill="#ffc985" {...line} />
      {order.map((i, at) => {
        const kind = INGREDIENTS[i]!
        // La ciliegina affonda un po' in quello che ha sotto.
        const sink = kind === 'ciliegia' ? (order[at - 1] === 6 ? 4 : -2) : 0
        const here = y + sink
        y -= RISE[kind]
        return (
          <g key={at} transform={`translate(0 ${here - 2})`}>
            <Piece kind={kind} />
          </g>
        )
      })}
    </>
  )
}

type Props = {
  order: number[]
  /** Per quanti ingredienti si lascia spazio: due gelati con lo stesso numero sono disegnati alla stessa misura. */
  room?: number
  label?: string
  className?: string
}
export const Cone = memo(function Cone({ order, room = Math.max(3, order.length), label, className }: Props) {
  const height = CONE + 17 * room + 12
  return (
    <svg
      viewBox={`-22 ${-height} 44 ${height + 3}`}
      className={className}
      {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })}
    >
      <ConePieces order={order} />
    </svg>
  )
})

/** Una vaschetta: l'ingrediente dentro la sua vasca d'acciaio. */
export const Tub = memo(function Tub({ kind }: { kind: Ingredient }) {
  const scale = kind === 'ciliegia' ? 1.05 : 1.12
  return (
    <svg viewBox="-26 -34 52 46" aria-hidden="true">
      {kind === 'ciliegia' ? (
        <>
          <g transform="translate(-9 2) scale(0.95)">
            <Piece kind={kind} />
          </g>
          <g transform={`translate(8 4) scale(${scale})`}>
            <Piece kind={kind} />
          </g>
        </>
      ) : (
        <g transform={`translate(0 2) scale(${scale})`}>
          <Piece kind={kind} />
        </g>
      )}
      <path d="M -24 0 L 24 0 L 21 9 Q 20.500 11 18 11 L -18 11 Q -20.500 11 -21 9 Z" fill="#dfe6f2" {...line} />
      <path d="M -18 4 L 6 4" stroke="#ffffff" strokeWidth={2.4} strokeLinecap="round" />
    </svg>
  )
})
