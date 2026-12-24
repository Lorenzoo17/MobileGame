import type { ReactNode } from 'react'
import css from './Ticket.module.css'

/*
 * Un biglietto della lotteria: la matrice con la lettera, che dopo la prova dice quante figure sono al posto giusto, e le
 * figure in fila. Le figure si riconoscono dalla forma, oltre che dal colore.
 */

const INK = '#1d1445'

export const LETTERS = 'ABCDEFGHIJKL'
export const FIGURES: { name: string; art: ReactNode }[] = [
  {
    name: 'stella',
    art: (
      <path
        d="M 20 4 L 25 14.500 L 36.500 16 L 28 24 L 30.200 35.500 L 20 30 L 9.800 35.500 L 12 24 L 3.500 16 L 15 14.500 Z"
        fill="#ffd43b"
      />
    ),
  },
  {
    name: 'ciliegie',
    art: (
      <>
        <path d="M 12 25 Q 14 12 25 5 Q 26 15 28 26" fill="none" />
        <path d="M 25 5 Q 34 2 37 9 Q 29 13 25 5 Z" fill="#5fd87a" />
        <circle cx={11.5} cy={28} r={7.5} fill="#ef4a55" />
        <circle cx={28.5} cy={29} r={7.5} fill="#ef4a55" />
      </>
    ),
  },
  {
    name: 'diamante',
    art: (
      <>
        <path d="M 11 7 L 29 7 L 37 17 L 20 36 L 3 17 Z" fill="#5cc8ff" />
        <path d="M 3 17 L 37 17 M 14 17 L 20 35 L 26 17" fill="none" strokeWidth={2} />
      </>
    ),
  },
  {
    name: 'quadrifoglio',
    art: (
      <>
        <path d="M 20 20 Q 20 32 26 38" fill="none" />
        {[-45, 45, 135, 225].map((turn) => (
          <path
            key={turn}
            d="M 20 20 C 9 14 11 1 17 1.500 C 19 1.700 20 4 20 4 C 20 4 21 1.700 23 1.500 C 29 1 31 14 20 20 Z"
            fill="#3fbf62"
            strokeWidth={2.4}
            transform={`rotate(${turn} 20 20)`}
          />
        ))}
      </>
    ),
  },
  {
    name: 'luna',
    art: <path d="M 24 4 A 16.500 16.500 0 1 0 36 27 A 14 14 0 0 1 24 4 Z" fill="#a98bff" />,
  },
  {
    name: 'cuore',
    art: <path d="M 20 35 C 6 26 3 19 3 14 C 3 4 16 3 20 12 C 24 3 37 4 37 14 C 37 19 34 26 20 35 Z" fill="#ff8fc7" />,
  },
]

type FigureProps = {
  kind: number
  /** Alla fine: era al posto giusto oppure no. */
  right?: boolean
}
const Figure = ({ kind, right }: FigureProps) => (
  <svg viewBox="0 0 40 40" className={right === false ? `${css.figure} ${css.wrong}` : css.figure} aria-hidden="true">
    {right && <rect x={-3.5} y={-3.5} width={47} height={47} rx={11} fill="#7dff8a" stroke={INK} strokeWidth={3} />}
    <g stroke={INK} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round">
      {FIGURES[kind]!.art}
    </g>
  </svg>
)

export const hitsText = (hits: number) => `${hits} ${hits === 1 ? 'giusta' : 'giuste'}`

type Props = {
  figures: number[]
  letter: string
  /** Quante figure sono al posto giusto; manca se il biglietto non è stato provato. */
  hits?: number
  won?: boolean
  /** È il biglietto già provato all'inizio del livello. */
  clue?: boolean
  /** Il biglietto vincente, quando si può far vedere: si illuminano le figure che stanno allo stesso posto. */
  against?: number[]
  /** La matrice sta di lato o sopra le figure. */
  tall?: boolean
}
/** Il disegno del biglietto: riempie lo spazio che gli si dà. */
export const Ticket = ({ figures, letter, hits, won = false, clue = false, against, tall = false }: Props) => {
  const state = won ? css.won : hits === undefined ? '' : `${css.tried} ${css[`hits${Math.min(3, hits)}`]}`
  return (
    <span className={`${css.ticket} ${tall ? css.tall : ''} ${state}`}>
      <span className={css.stub}>
        {won ? (
          tall ? (
            <b>Vince!</b>
          ) : (
            <>
              <b>★</b> <small>vince</small>
            </>
          )
        ) : hits === undefined ? (
          <b>{letter}</b>
        ) : (
          <>
            {clue && <small className={css.clue}>indizio</small>}
            <b>{hits}</b> <small>{hits === 1 ? 'giusta' : 'giuste'}</small>
          </>
        )}
      </span>
      <span className={css.figures}>
        {figures.map((kind, i) => (
          <Figure key={i} kind={kind} right={against && kind === against[i]} />
        ))}
      </span>
    </span>
  )
}
