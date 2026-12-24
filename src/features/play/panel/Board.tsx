import type { CSSProperties, ReactNode } from 'react'
import { lineOf, type Prize } from '../../../../shared/panel.ts'
import css from './Board.module.css'

/*
 * Il pannello con le sue figure, e i cartellini dei premi con le combinazioni da copiare. Le figure si riconoscono dalla
 * forma, oltre che dal colore.
 */

const INK = '#1d1445'

export const FIGURES: { name: string; art: ReactNode }[] = [
  {
    name: 'papera',
    art: (
      <>
        <path
          d="M 4 24 C 9 26 13 24 16 21 C 11 17 11 5 21 4 C 30 3 34 11 30 18 C 38 21 38 36 25 36 L 16 36 C 8 36 4 31 4 24 Z"
          fill="#ffd43b"
        />
        <path d="M 30 10 L 38 13 L 30 16 Z" fill="#ff9a4d" />
        <circle cx={24} cy={11} r={1.6} fill={INK} />
        <path d="M 17 27 Q 22 32 28 26" fill="none" strokeWidth={2.4} />
      </>
    ),
  },
  {
    name: 'palloncino',
    art: (
      <>
        <path d="M 20 29 Q 15 33 20 38" fill="none" />
        <path d="M 20 2 C 30 2 34 10 32 17 C 30 23 25 27 20 27 C 15 27 10 23 8 17 C 6 10 10 2 20 2 Z" fill="#ef4a55" />
        <path d="M 17 31 L 20 26 L 23 31 Z" fill="#ef4a55" />
        <path d="M 14 14 Q 14 8 19 7" fill="none" stroke="#ffb3a6" />
      </>
    ),
  },
  {
    name: 'pesciolino',
    art: (
      <>
        <path d="M 25 20 L 38 9 L 36 20 L 38 31 Z" fill="#2f9be0" />
        <path d="M 2 20 C 7 7 22 6 30 20 C 22 34 7 33 2 20 Z" fill="#5cc8ff" />
        <circle cx={10} cy={17} r={2} fill={INK} />
        <path d="M 17 13 Q 21 20 17 27" fill="none" strokeWidth={2.4} />
      </>
    ),
  },
  {
    name: 'lecca-lecca',
    art: (
      <>
        <path d="M 20 27 L 20 38" fill="none" strokeWidth={6} />
        <circle cx={20} cy={15} r={13} fill="#b07bff" />
        <path d="M 20 15 C 20 11 26 12 25 17 C 24 22 14 22 13 15 C 12 8 20 5 26 7" fill="none" stroke="#ffffff" />
      </>
    ),
  },
  {
    name: 'trottola',
    art: (
      <>
        <path d="M 20 10 L 20 2" fill="none" strokeWidth={5} />
        <path d="M 7 13 Q 20 5 33 13 L 37 19 L 20 38 L 3 19 Z" fill="#3fbf62" />
        <path d="M 3 19 L 37 19 L 29 28 L 11 28 Z" fill="#c6ee52" />
      </>
    ),
  },
  {
    name: 'orsetto',
    art: (
      <>
        <circle cx={9} cy={10} r={6} fill="#c9773f" />
        <circle cx={31} cy={10} r={6} fill="#c9773f" />
        <path d="M 20 5 C 32 5 36 14 35 22 C 34 32 27 36 20 36 C 13 36 6 32 5 22 C 4 14 8 5 20 5 Z" fill="#c9773f" />
        <ellipse cx={20} cy={26} rx={8} ry={6.5} fill="#ffd9a0" strokeWidth={2.4} />
        <circle cx={13} cy={17} r={1.8} fill={INK} />
        <circle cx={27} cy={17} r={1.8} fill={INK} />
        <circle cx={20} cy={24} r={1.8} fill={INK} />
      </>
    ),
  },
]

export const Figure = ({ kind }: { kind: number }) => (
  <svg viewBox="0 0 40 40" className={css.figure} aria-hidden="true">
    <g stroke={INK} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round">
      {FIGURES[kind]!.art}
    </g>
  </svg>
)

type BoardProps = {
  size: number
  cells: number[]
  /** Le caselle prese, in ordine. */
  path: number[]
  /** Illumina dove si può prendere la prossima figura. */
  live?: boolean
  /** La strada giusta, in verde. */
  answer?: boolean
  /** Rimpicciolito, per stare accanto a un altro. */
  small?: boolean
  onPick?: (cell: number) => void
  /** Una casella toccata dove non si può. */
  wrong?: { key: number; cell: number } | null
  label: string
}
export function Board({ size, cells, path, live = false, answer = false, small = false, onPick, wrong, label }: BoardProps) {
  const line = live ? lineOf(size, path) : []
  const column = path.length % 2 === 1
  const last = path.at(-1) ?? 0
  const at = (cell: number) => `${(cell % size) + 0.5},${Math.floor(cell / size) + 0.5}`
  return (
    <div
      className={`${css.board} ${answer ? css.answer : ''} ${small ? css.small : ''}`}
      style={{ '--size': size } as CSSProperties}
      role="group"
      aria-label={label}
    >
      {live && (
        <span
          key={path.length}
          className={css.strip}
          style={
            column ? { gridArea: `1 / ${(last % size) + 1} / -1 / auto` } : { gridArea: `${Math.floor(last / size) + 1} / 1 / auto / -1` }
          }
        />
      )}
      <svg viewBox={`0 0 ${size} ${size}`} preserveAspectRatio="none" className={css.way} aria-hidden="true">
        <polyline points={path.map(at).join(' ')} />
        <polyline points={path.map(at).join(' ')} />
      </svg>
      {cells.map((kind, cell) => {
        const order = path.indexOf(cell) + 1
        const open = line.includes(cell) && !order
        const name = `${FIGURES[kind]!.name}, riga ${Math.floor(cell / size) + 1}, colonna ${(cell % size) + 1}`
        const style = { gridArea: `${Math.floor(cell / size) + 1} / ${(cell % size) + 1}` }
        const face = (
          <>
            <Figure kind={kind} />
            {order > 0 && <b>{order}</b>}
          </>
        )
        const looks = `${css.cell} ${order ? css.taken : open ? css.open : live ? css.shut : ''}`
        if (!onPick)
          return (
            <span key={cell} className={looks} style={style}>
              {face}
            </span>
          )
        return (
          <button
            key={wrong?.cell === cell ? `${cell}-${wrong.key}` : cell}
            type="button"
            data-cell={cell}
            className={wrong?.cell === cell ? `${looks} ${css.wrong}` : looks}
            style={style}
            aria-label={order ? `${name}, presa per ${order}ª` : name}
            aria-disabled={!open}
            onClick={() => onPick(cell)}
          >
            {face}
          </button>
        )
      })}
    </div>
  )
}

type CardProps = { prize: Prize; done: number; won: boolean; lost: boolean }
/** Il cartellino di un premio: la combinazione, a che punto si è, e quanto vale. */
export const PrizeCard = ({ prize: { figures, coins }, done, won, lost }: CardProps) => (
  <li
    className={`${css.card} ${won ? css.won : lost ? css.lost : ''}`}
    aria-label={`${figures.map((kind) => FIGURES[kind]!.name).join(', ')}: ${coins} gettoni${won ? ', vinto' : lost ? ', perso' : ''}`}
  >
    <span className={css.combo}>
      {figures.map((kind, i) => (
        <span key={i} className={i < done ? css.got : undefined}>
          <Figure kind={kind} />
        </span>
      ))}
    </span>
    <b>{won ? `✓ ${coins}` : coins}</b>
  </li>
)
