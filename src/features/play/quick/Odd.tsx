import { useEffect, useRef, useState } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import {
  MIN_LOOK_MS,
  ODD_MS,
  ODD_SLIP_MS,
  oddRules,
  readTouches,
  type Crowd,
  type OddData,
  type OddMove,
  type Trait,
} from '../../../../shared/quick/odd.ts'
import { silhouetteOf } from '../../../components/Avatar.tsx'
import { play } from '../../../audio/engine.ts'
import { Count, Finger, INK, makeQuick, Scene, MINT, Stage, YELLOW, type QuickLastProps, type QuickPlayProps } from './Quick.tsx'
import { BigTop, Bunting, Curtains, Planks } from './decor.tsx'
import css from './Quick.module.css'

const COLORS = [YELLOW, '#ff8270', MINT, '#74ccff', '#ffa6d5']
const NAMES: Record<Trait, string> = { occhio: 'l’occhio', bocca: 'il sorriso', ciglio: 'il sopracciglio', forma: 'la sagoma' }

/** Un personaggio della folla, in un quadrato di 100. L'intruso ha un trait, grande big. */
function Face({ shape, color, trait, big = 1 }: { shape: AvatarShape; color: string; trait?: Trait; big?: number }) {
  const mouth = 13 - (trait === 'bocca' ? 24 * big : 0)
  const body = trait === 'forma' ? `translate(50 50) scale(${1 + 0.15 * big} ${1 - 0.13 * big}) translate(-50 -50)` : undefined
  return (
    <>
      <g transform={body}>
        <g fill={INK} stroke={INK} strokeWidth="7" strokeLinejoin="round">
          {silhouetteOf(shape)}
        </g>
        <g fill={color}>{silhouetteOf(shape)}</g>
      </g>
      <ellipse cx="36" cy="50" rx="5.6" ry="7.6" fill={INK} />
      <ellipse cx="64" cy="50" rx="5.6" ry={trait === 'occhio' ? 7.6 - 5.6 * big : 7.6} fill={INK} />
      <g fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round">
        <path d="M29 36h14" />
        <path d={trait === 'ciglio' ? `M57 ${36 - 3 * big}L71 ${36 - 13 * big}` : 'M57 36h14'} />
        <path d={`M37 ${67 + (13 - mouth) / 4}q13 ${mouth} 26 0`} />
      </g>
    </>
  )
}

function Play({ data, save, finish, error }: QuickPlayProps<OddData, OddMove>) {
  const run = useRef({ touches: [] as number[], last: 0, from: 0 })
  const [touches, setTouches] = useState<number[]>([])
  const [over, setOver] = useState(false)
  const now = readTouches(data, { touches })!
  // Trovati tutti (non succede quasi mai): resta l'ultimo gruppo.
  const crowd = data.crowds[now.found] ?? data.crowds.at(-1)!
  const started = touches.length > 0
  const slips = now.wrong * ODD_SLIP_MS
  const missed = started && touches.at(-1)! % 100 !== data.crowds[now.found - 1]?.spot ? touches.at(-1)! % 100 : null

  const touch = (cell: number) => {
    const r = run.current
    const at = Math.round(performance.now())
    const gap = r.touches.length ? at - r.last : 0
    if (over || (r.touches.length && gap < MIN_LOOK_MS)) return
    const next = [...r.touches, gap * 100 + cell]
    const end = readTouches(data, { touches: next })
    if (!end) return
    if (!r.touches.length) r.from = at
    r.touches = next
    r.last = at
    save({ touches: next })
    setTouches(next)
    play(end.wrong > now.wrong ? 'quick.bad' : 'quick.good', { n: Math.min(10, now.found) })
    if (end.found < data.crowds.length) return
    setOver(true)
    play('game.win', { after: 150 })
    finish({ touches: next })
  }
  // Il tempo finisce prima a ogni sbaglio.
  useEffect(() => {
    if (!started || over) return
    const left = ODD_MS - slips - (performance.now() - run.current.from)
    const end = setTimeout(
      () => {
        setOver(true)
        play('game.win')
        finish({ touches: run.current.touches })
      },
      Math.max(0, left),
    )
    return () => clearTimeout(end)
  }, [started, slips, over]) // eslint-disable-line react-hooks/exhaustive-deps
  const spent = started ? slips + (run.current.last - run.current.from) : 0
  // La barra riparte solo quando cambia la penalità: in mezzo scorre da sola.
  const bar = useRef({ slips: -1, spent: 0 })
  if (started && bar.current.slips !== slips) bar.current = { slips, spent: Math.min(ODD_MS, spent) }

  return (
    <Stage
      sky="#3b2f86"
      sign={
        <>
          <Count>{now.found}</Count> {now.found === 1 ? 'trovato' : 'trovati'}
        </>
      }
      clock={started ? ODD_MS : null}
      spent={bar.current.spent}
      over={over ? 'Tempo!' : null}
      error={error}
    >
      <Scene
        label=""
        back={(high) => (
          <>
            <BigTop high={high} color="#3b2f86" />
            <Planks high={high} floor={high * 0.16} color="#6a4a9c" />
            <Curtains high={high} color="#6a3fc4" wide={9} />
            <Bunting />
          </>
        )}
      />
      <div key={now.found} className={css.crowd} style={{ '--cols': crowd.cols, '--rows': crowd.rows } as React.CSSProperties}>
        {Array.from({ length: crowd.cols * crowd.rows }, (_, i) => (
          <button
            key={missed === i ? `no-${touches.length}` : i}
            type="button"
            data-sound="none"
            aria-label={`Personaggio ${i + 1}`}
            className={missed === i ? css.shake : over && i === crowd.spot ? css.found : undefined}
            onPointerDown={() => touch(i)}
          >
            <svg viewBox="-8 -8 116 116" aria-hidden="true">
              <Face shape={crowd.shape} color={COLORS[crowd.tint]!} trait={i === crowd.spot ? crowd.trait : undefined} big={crowd.big} />
            </svg>
          </button>
        ))}
      </div>
      {now.wrong > 0 && (
        <p key={now.wrong} className={css.fine}>
          −{ODD_SLIP_MS / 1000} secondi
        </p>
      )}
    </Stage>
  )
}

/** Gli ultimi trovati: ogni intruso vicino a uno normale non serve, basta la fila di chi si è fatto scoprire. */
function Last({ data, move }: QuickLastProps<OddData, OddMove>) {
  const found = data.crowds.slice(0, readTouches(data, move)?.found ?? 0)
  const cols = found.length > 12 ? 8 : found.length > 6 ? 5 : 3
  const rows = Math.max(2, Math.ceil(found.length / cols))
  return (
    <svg viewBox={`-6 -6 ${cols * 100 + 12} ${rows * 100 + 12}`} style={{ background: '#3b2f86' }}>
      {found.map((crowd, i) => (
        <g key={i} transform={`translate(${(i % cols) * 100 + 8} ${Math.floor(i / cols) * 100 + 8}) scale(.84)`}>
          <Face shape={crowd.shape} color={COLORS[crowd.tint]!} trait={crowd.trait} big={crowd.big} />
        </g>
      ))}
    </svg>
  )
}

const Group = ({ odd, finger }: { odd: Partial<Crowd>; finger?: boolean }) => (
  <>
    <rect width="100" height="100" fill="#3b2f86" />
    {[0, 1, 2, 3].map((i) => (
      <g key={i} transform={`translate(${6 + (i % 2) * 46} ${6 + Math.floor(i / 2) * 46}) scale(.42)`}>
        <Face shape="tondo" color={YELLOW} trait={i === 1 ? odd.trait : undefined} />
      </g>
    ))}
    {finger && <Finger x={78} y={34} size={0.8} />}
  </>
)
export const oddClient = makeQuick({
  id: 'intruso',
  rules: oddRules,
  Play,
  Last,
  title: 'Gli intrusi scoperti',
  detail(data, move) {
    const end = readTouches(data, move)
    if (!end) return ''
    const missed = data.crowds[end.found]
    return end.wrong ? `${end.wrong} ${end.wrong === 1 ? 'errore' : 'errori'}` : missed ? `sfuggito: ${NAMES[missed.trait]}` : ''
  },
  guide: [
    { text: 'Uno è diverso', art: <Group odd={{ trait: 'occhio' }} /> },
    { text: 'Toccalo', art: <Group odd={{ trait: 'occhio' }} finger /> },
    {
      text: 'Errore: −3 s',
      art: (
        <>
          <Group odd={{ trait: 'ciglio' }} />
          <path d="M12 58l30 30m0-30L12 88" stroke="#ff5a5f" strokeWidth="8" strokeLinecap="round" />
        </>
      ),
    },
  ],
  retry: 'Riprova con altri intrusi',
  tiebreak: 'A parità di intrusi vince chi ha trovato prima l’ultimo.',
})
