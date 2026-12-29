import { ArrowDown, ArrowUp, CircleHelp, Minus } from 'lucide-react'
import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { LeaderboardDto, PlayerDto } from '../../../shared/api.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Segmented } from '../../components/Segmented.tsx'
import { Sheet } from '../../components/Sheet.tsx'
import { formatLongDay, formatNumber, formatShortDay } from '../../lib/format.ts'
import { useSize } from '../../lib/useSize.ts'
import type { LineStyle } from './colors.ts'
import { labelsOf, seriesOf, sinceOf, ticksOf, type Metric, type Series } from './trend.ts'
import styles from './Trend.module.css'

const METRICS = [
  { value: 'gettoni', label: 'Gettoni' },
  { value: 'posizione', label: 'Posizione' },
] as const

const CAPTION: Record<Metric, string> = {
  gettoni: 'Gettoni totali',
  posizione: 'Posto in classifica',
}

const textOf = (metric: Metric, value: number) => (metric === 'gettoni' ? formatNumber(value) : `${value}°`)

/** Quanto si è saliti o scesi. Nella posizione salire vuol dire un numero più basso. */
function Delta({ metric, from, to }: { metric: Metric; from: number; to: number }) {
  const change = metric === 'posizione' ? from - to : to - from
  const unit = metric === 'gettoni' ? 'gett.' : 'pos.'
  const Icon = change > 0 ? ArrowUp : change < 0 ? ArrowDown : Minus
  return (
    <span className={change < 0 ? `${styles.delta} ${styles.down}` : styles.delta}>
      <Icon size={18} strokeWidth={3} aria-hidden="true" />
      {change > 0 ? '+' : change < 0 ? '−' : ''}
      {formatNumber(Math.abs(change))} {unit}
    </span>
  )
}

const HEIGHT = 232
const TOP = 14
const BOTTOM = 26
const RIGHT = 14

type ChartProps = {
  metric: Metric
  dates: string[]
  series: Series[]
  lines: Map<string, LineStyle>
  nameOf: (id: string) => string
  selected: string
  /** Solo la linea scelta, senza le altre. */
  alone: boolean
  day: number
  onDay: (day: number) => void
}

/** Le linee di tutti; scorrendo il dito sul grafico si legge un altro giorno. */
function Chart({ metric, dates, series, lines, nameOf, selected, alone, day, onDay }: ChartProps) {
  const { ref, size } = useSize<HTMLDivElement>()
  const width = size?.width ?? 0
  const left = metric === 'gettoni' ? 46 : 28
  const ticks = ticksOf(metric, series, series.length)
  const [low, high] = [ticks[0]!, ticks.at(-1)!]
  const number = (date: string) => Number(date.slice(8))
  const [firstDay, lastDay] = [number(dates[0]!), number(dates.at(-1)!)]
  const x = (i: number) => left + ((number(dates[i]!) - firstDay) / (lastDay - firstDay || 1)) * (width - left - RIGHT)
  const y = (value: number) => HEIGHT - BOTTOM - ((value - low) / (high - low)) * (HEIGHT - BOTTOM - TOP)
  const base = HEIGHT - BOTTOM

  const pick = (event: PointerEvent<HTMLDivElement>) => {
    const at = event.clientX - event.currentTarget.getBoundingClientRect().left
    let nearest = 0
    dates.forEach((_, i) => {
      if (Math.abs(x(i) - at) < Math.abs(x(nearest) - at)) nearest = i
    })
    if (nearest !== day) onDay(nearest)
  }
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key]
    if (!step) return
    event.preventDefault()
    onDay(Math.min(dates.length - 1, Math.max(0, day + step)))
  }

  // La linea scelta si disegna per ultima, sopra le altre.
  const shown = series
    .filter((s) => !alone || s.playerId === selected)
    .toSorted((a, b) => Number(a.playerId === selected) - Number(b.playerId === selected))
  const pointsOf = ({ values }: Series) => values.map((v, i) => ({ x: x(i), y: y(v) }))
  const pathOf = (points: { x: number; y: number }[]) =>
    points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('')

  return (
    <div
      ref={ref}
      className={styles.chart}
      role="slider"
      tabIndex={0}
      aria-label="Giorno mostrato nel grafico"
      aria-valuemin={0}
      aria-valuemax={dates.length - 1}
      aria-valuenow={day}
      aria-valuetext={`${formatLongDay(dates[day]!)}: ${series.map((s) => `${nameOf(s.playerId)} ${textOf(metric, s.values[day]!)}`).join(', ')}`}
      onPointerDown={pick}
      onPointerMove={(event) => (event.pressure > 0 || event.pointerType === 'mouse' ? pick(event) : undefined)}
      onKeyDown={onKey}
    >
      {width > 0 && (
        <svg width={width} height={HEIGHT} aria-hidden="true">
          {ticks.map((tick) => (
            <g key={tick}>
              <line x1={left} x2={width - RIGHT} y1={y(tick)} y2={y(tick)} className={styles.grid} />
              <text x={left - 9} y={y(tick)} dy="0.34em" textAnchor="end" className={styles.axis}>
                {textOf(metric, tick)}
              </text>
            </g>
          ))}
          {labelsOf(dates).map((i) => (
            <text key={i} x={x(i)} y={HEIGHT - 6} textAnchor="middle" className={styles.axis}>
              {number(dates[i]!)}
            </text>
          ))}
          <line x1={x(day)} x2={x(day)} y1={TOP - 8} y2={base} className={styles.cursor} />
          {shown.map((s) => {
            const points = pointsOf(s)
            const main = s.playerId === selected
            const { color, dash } = lines.get(s.playerId)!
            const path = pathOf(points)
            return (
              <g key={s.playerId} style={{ color }}>
                {main && metric !== 'posizione' && points.length > 1 && (
                  <path d={`${path}L${points.at(-1)!.x} ${base}L${points[0]!.x} ${base}z`} fill="currentColor" opacity="0.1" />
                )}
                <path d={path} className={main ? `${styles.line} ${styles.main}` : styles.line} strokeDasharray={dash} />
              </g>
            )
          })}
          {shown.map((s) => {
            const value = s.values[day]!
            const main = s.playerId === selected
            return (
              <circle
                key={s.playerId}
                cx={x(day)}
                cy={y(value)}
                r={main ? 7 : 5}
                fill={lines.get(s.playerId)!.color}
                className={styles.dot}
              />
            )
          })}
        </svg>
      )}
    </div>
  )
}

type Props = {
  board: LeaderboardDto
  players: PlayerDto[]
  lines: Map<string, LineStyle>
  selected: string
  onSelect: (id: string) => void
}

/** L'andamento della stagione: gettoni e posizione di ognuno, giorno per giorno. */
export function Trend({ board, players, lines, selected, onSelect }: Props) {
  const [metric, setMetric] = useState<Metric>('gettoni')
  const [alone, setAlone] = useState(false)
  const [chosenDay, setDay] = useState<number | null>(null)
  const [helping, setHelping] = useState(false)
  const dates = board.trend.map((d) => d.date)
  if (dates.length === 0) return null

  const day = Math.min(chosenDay ?? dates.length - 1, dates.length - 1)
  const series = seriesOf(
    board.trend,
    players.map((p) => p.id),
    metric,
  )
  const player = players.find((p) => p.id === selected) ?? players[0]!
  const { values } = series.find((s) => s.playerId === player.id)!
  const value = values[day]!
  const since = sinceOf(day)
  const nameOf = (id: string) => players.find((p) => p.id === id)?.name ?? ''

  return (
    <section className={styles.section} aria-labelledby="andamento">
      <header className={styles.header}>
        <h2 id="andamento">Andamento</h2>
        <button type="button" className={styles.help} aria-label="Come si leggono i grafici" onClick={() => setHelping(true)}>
          <CircleHelp size={26} strokeWidth={2.2} />
        </button>
      </header>
      <div className={styles.card}>
        <Segmented label="Cosa mostrare" value={metric} options={METRICS} onChange={setMetric} />
        <div className={styles.now}>
          <Avatar avatar={player.avatar} size={52} />
          <p>
            <span className={styles.who}>
              {player.name} · {formatLongDay(dates[day]!)}
            </span>
            <span className={styles.value}>{textOf(metric, value)}</span>
          </p>
          {since < day && <Delta metric={metric} from={values[since]!} to={value} />}
        </div>
        <p className={styles.captions}>
          <span>{CAPTION[metric]}</span>
          {since < day && <span>dal {formatShortDay(dates[since]!)}</span>}
        </p>
        <Chart
          metric={metric}
          dates={dates}
          series={series}
          lines={lines}
          nameOf={nameOf}
          selected={player.id}
          alone={alone}
          day={day}
          onDay={setDay}
        />
        <div className={styles.chips} role="group" aria-label="Di chi">
          {players.map((p) => {
            const { color, dash } = lines.get(p.id)!
            const active = p.id === player.id
            return (
              <button
                key={p.id}
                type="button"
                className={alone && !active ? `${styles.chip} ${styles.off}` : styles.chip}
                style={{ color }}
                aria-pressed={active}
                onClick={() => {
                  // Toccando di nuovo la persona già scelta restano lei e nessun altro; ancora, e tornano tutti.
                  setAlone(active && !alone)
                  onSelect(p.id)
                }}
              >
                <Avatar avatar={p.avatar} size={24} />
                <span className={styles.chipName}>{p.name}</span>
                <svg className={styles.sample} aria-hidden="true">
                  <line x1="2" x2="100%" y1="2.5" y2="2.5" strokeDasharray={dash} />
                </svg>
              </button>
            )
          })}
        </div>
        {players.length > 1 && <p className={styles.tip}>Tocca un nome due volte per isolarlo.</p>}
      </div>

      {helping && (
        <Sheet title="Come si leggono" onClose={() => setHelping(false)}>
          <dl className={styles.terms}>
            <dt>Gettoni</dt>
            <dd>Quelli presi dall’inizio del mese, un giorno sull’altro.</dd>
            <dt>Posizione</dt>
            <dd>Il posto in classifica a ogni giornata. Il primo è in alto.</dd>
          </dl>
          <p>Scorri il dito sul grafico per leggere un altro giorno.</p>
        </Sheet>
      )}
    </section>
  )
}
