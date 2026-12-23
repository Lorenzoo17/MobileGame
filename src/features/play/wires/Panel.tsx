import { memo, useMemo, type ReactNode } from 'react'
import { crossedAt, piecesOf, through, type Level, type Piece } from '../../../../shared/wires.ts'
import { INK, SCREEN, WIRES } from './look.ts'
import { PartArt } from './PartArt.tsx'
import css from './Panel.module.css'

type Props = {
  level: Level
  width: number
  height: number
  /** A che punto del livello si è, per gli interruttori: basta passarlo quando cambia qualcosa. */
  t?: number
  /** L'interruttore di questa fila sta per spostarsi. */
  warning?: boolean[]
  /** La presa tagliata. */
  cut?: number | null
  /** Il pezzo giusto si è spento. */
  off?: boolean
  /** Fa vedere la strada del filo giusto. */
  solved?: boolean
  label: string
}

/** I disegni sopra ai coperchi: un ingranaggio che gira, un manometro, una grata, i pulsanti. */
const COVER_ART: readonly ((r: number) => ReactNode)[] = [
  (r) => (
    <g className={css.slowSpin}>
      {[0, 45, 90, 135].map((a) => (
        <rect key={a} x={-r * 0.2} y={-r} width={r * 0.4} height={r * 2} rx={2} transform={`rotate(${a})`} fill="#ffb84d" />
      ))}
      <circle r={r * 0.74} fill="#ffb84d" />
      <circle r={r * 0.3} fill={INK} />
    </g>
  ),
  (r) => (
    <>
      <circle r={r} fill="#ffffff" stroke={INK} strokeWidth={2.5} />
      <path
        d={`M ${-r * 0.6} ${r * 0.2} A ${r * 0.62} ${r * 0.62} 0 0 1 ${r * 0.6} ${r * 0.2}`}
        fill="none"
        stroke="#57cc73"
        strokeWidth={3}
      />
      <path d={`M 0 ${r * 0.25} L ${r * 0.4} ${-r * 0.35}`} stroke="#ff5a52" strokeWidth={3} strokeLinecap="round" className={css.needle} />
    </>
  ),
  (r) => (
    <>
      {[-1, 0, 1].map((i) => (
        <rect key={i} x={-r * 1.3} y={i * r * 0.62 - 2} width={r * 2.6} height={4} rx={2} fill={INK} />
      ))}
    </>
  ),
  (r) => (
    <>
      {['#ff5a52', '#ffd43b', '#57cc73'].map((color, i) => (
        <circle key={color} cx={(i - 1) * r * 1.1} r={r * 0.46} fill={color} stroke={INK} strokeWidth={2} />
      ))}
    </>
  ),
]

/** Il quadro dei fili: in cima i pezzi, in fondo le prese (che stanno sotto, fuori dal disegno). */
export const Panel = memo(function Panel({ level, width, height, t = 0, warning, cut = null, off = false, solved = false, label }: Props) {
  const { parts, rows, colors, target } = level
  const col = width / parts.length
  const size = Math.min(col - 7, 54)
  const top = size + 14
  const tail = Math.max(22, height * 0.075)
  const step = (height - top - tail) / rows.length
  const w = Math.max(5, Math.min(10, col * 0.16))
  const x = (column: number) => (column + 0.5) * col
  const y = (row: number) => top + row * step
  const half = Math.min(step * 0.42, 24)
  const pieces = useMemo(() => piecesOf(parts.length, rows), [parts, rows])

  const bend = (from: number, to: number, r: number) =>
    from === to ? `L ${x(to)} ${y(r + 1)}` : `C ${x(from)} ${y(r + 0.55)} ${x(to)} ${y(r + 0.45)} ${x(to)} ${y(r + 1)}`
  const pathOf = ({ from, to, columns }: Piece) => {
    const first = Math.ceil(from)
    const parts = [`M ${x(columns[0]!)} ${from ? y(from) : size}`, `L ${x(columns[0]!)} ${y(first)}`]
    columns.slice(1).forEach((column, i) => parts.push(bend(columns[i]!, column, first + i)))
    parts.push(`L ${x(columns.at(-1)!)} ${to === rows.length ? height : y(to)}`)
    return parts.join(' ')
  }
  const answer = useMemo(() => {
    const columns = [target]
    for (const row of rows) columns.push(through(row, columns.at(-1)!, t))
    return columns
  }, [rows, target, t])

  return (
    <svg className={css.panel} width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label}>
      {pieces.map((piece, n) => {
        const { color, dash } = WIRES[colors[n]!]!
        const d = pathOf(piece)
        return (
          <g key={n} fill="none" strokeLinejoin="round">
            <path d={d} stroke={SCREEN} strokeWidth={w + 6} />
            <path d={d} stroke={color} strokeWidth={w} />
            {dash && <path d={d} stroke={dash} strokeWidth={w * 0.34} strokeDasharray={`${w * 0.9} ${w * 1.1}`} />}
          </g>
        )
      })}
      {rows.map(({ cover, lever }, r) => {
        const cy = y(r + 0.5)
        return (
          <g key={r}>
            {cover && (
              <g transform={`translate(${(x(cover[0]) + x(cover[1])) / 2} ${cy})`} opacity={solved ? 0.35 : 1}>
                <rect
                  x={(-(cover[1] - cover[0]) * col) / 2 - w - 7}
                  y={-step * 0.4}
                  width={(cover[1] - cover[0]) * col + 2 * w + 14}
                  height={step * 0.8}
                  rx={8}
                  fill="#9b8fe0"
                  stroke={INK}
                  strokeWidth={3}
                />
                {[-1, 1].map((side) => (
                  <circle key={side} cx={side * (((cover[1] - cover[0]) * col) / 2 + w)} r={2.6} fill={INK} />
                ))}
                {COVER_ART[cover[2]]?.(step * 0.27)}
              </g>
            )}
            {lever && (
              <g className={warning?.[r] ? css.warning : undefined}>
                <rect
                  x={x(lever.at) - w - 8}
                  y={cy - half}
                  width={col + 2 * w + 16}
                  height={2 * half}
                  rx={9}
                  fill="#3d2fa0"
                  stroke={lever.every ? '#ff8270' : '#ffd43b'}
                  strokeWidth={3}
                  className={css.box}
                />
                {[0, 1].map((side) => {
                  const [from, to] = [lever.at + side, lever.at + (crossedAt(lever, t) ? 1 - side : side)]
                  const d = `M ${x(from)} ${cy - half} C ${x(from)} ${cy} ${x(to)} ${cy} ${x(to)} ${cy + half}`
                  return (
                    <g key={side} fill="none">
                      <path d={d} stroke="#3d2fa0" strokeWidth={w + 4} />
                      <path d={d} stroke="#fff6cf" strokeWidth={w * 0.8} />
                    </g>
                  )
                })}
              </g>
            )}
          </g>
        )
      })}
      {solved && (
        <g fill="none" strokeLinejoin="round" strokeLinecap="round">
          {[
            { stroke: INK, width: w + 8 },
            { stroke: '#ffffff', width: w + 3 },
          ].map(({ stroke, width: strokeWidth }) => (
            <path
              key={stroke}
              d={`M ${x(target)} ${size} L ${x(target)} ${y(0)} ${answer
                .slice(1)
                .map((column, r) => bend(answer[r]!, column, r))
                .join(' ')} L ${x(answer.at(-1)!)} ${height}`}
              stroke={stroke}
              strokeWidth={strokeWidth}
            />
          ))}
          <path
            d={`M ${x(target)} ${size} L ${x(target)} ${y(0)} ${answer
              .slice(1)
              .map((column, r) => bend(answer[r]!, column, r))
              .join(' ')} L ${x(answer.at(-1)!)} ${height}`}
            stroke="#ff8270"
            strokeWidth={w * 0.5}
            strokeDasharray={`${w} ${w * 1.4}`}
            className={css.flow}
          />
        </g>
      )}
      {parts.map((part, i) => (
        <PartArt key={part} part={part} x={x(i)} y={size / 2 + 4} size={size} target={i === target} on={!(off && i === target)} />
      ))}
      {cut !== null && (
        <g transform={`translate(${x(cut)} ${height - tail * 0.5})`}>
          <rect x={-w} y={-7} width={2 * w} height={14} fill={SCREEN} />
          <path
            d={`M -3 -7 l -2 4 M 0 -7 l 0 5 M 3 -7 l 2 4 M -3 7 l -2 -4 M 0 7 l 0 -5 M 3 7 l 2 -4`}
            stroke="#ffb84d"
            strokeWidth={1.8}
          />
        </g>
      )}
    </svg>
  )
})
