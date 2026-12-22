import { gradeOf, LANES, WINDOW, type BandData, type Mark } from '../../../../shared/band.ts'
import { LANE_COLORS } from './Musician.tsx'

/** Presa bene, presa un po' presto o tardi, persa. */
const colorOf = (mark: Mark | undefined) => {
  if (!mark || mark.kind === 'saltata') return '#5d50a8'
  const grade = gradeOf(mark.off)
  return grade === 'perfetta' ? '#7bd88f' : grade === 'buona' ? '#ffd43b' : '#ffa63d'
}

const INK = '#1d1445'
const WIDTH = 300
const ROW = 11
const SYSTEM = LANES * ROW + 9

/** Lo spartito di com'è andata: ogni nota al suo posto, con il colore di quanto era a tempo e una croce sui tocchi a vuoto. */
export function Sheet({ data, marks, label }: { data: BandData; marks: readonly Mark[]; label: string }) {
  const from = data.bars[1]!.at - WINDOW
  const half = (data.end - from) / 2
  const place = (time: number, lane: number) => {
    const system = time - from >= half ? 1 : 0
    return { x: 6 + ((time - from - system * half) / half) * (WIDTH - 12), y: system * SYSTEM + ROW * (lane + 0.5) + 3 }
  }
  const taken = new Map(marks.filter((m) => m.kind === 'presa' || m.kind === 'saltata').map((m) => [m.note, m]))
  return (
    <svg viewBox={`0 0 ${WIDTH} ${SYSTEM * 2 - 3}`} role="img" aria-label={label}>
      <rect width={WIDTH} height={SYSTEM * 2 - 3} rx="8" fill="#2a1f6e" />
      {[0, 1].map((system) =>
        LANE_COLORS.map((color, lane) => (
          <path
            key={`${system}${color}`}
            d={`M6 ${system * SYSTEM + ROW * (lane + 0.5) + 3}H${WIDTH - 6}`}
            stroke={color}
            strokeWidth="1"
            opacity="0.45"
          />
        )),
      )}
      {data.notes.map((note, i) => {
        const { x, y } = place(note.at, note.lane)
        const fill = colorOf(taken.get(i))
        const tail = Math.min(WIDTH - 6 - x, (note.hold / half) * (WIDTH - 12))
        return (
          <g key={i}>
            {note.hold > 0 && <path d={`M${x} ${y}h${tail}`} stroke={fill} strokeWidth="3" strokeLinecap="round" />}
            <circle cx={x} cy={y} r="3" fill={fill} stroke={INK} strokeWidth="0.8" />
          </g>
        )
      })}
      {marks
        .filter((m) => m.kind === 'vuoto')
        .map((m) => {
          const { x, y } = place(m.time, m.lane)
          return (
            <path
              key={`${m.time}-${m.lane}`}
              d={`M${x - 2} ${y - 2}l4 4m0-4l-4 4`}
              stroke="#ff8270"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
          )
        })}
    </svg>
  )
}
