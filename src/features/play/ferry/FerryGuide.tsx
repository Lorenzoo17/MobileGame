import type { FerryMap } from '../../../../shared/ferry.ts'
import { FerryBoard } from './FerryBoard.tsx'
import board from './FerryBoard.module.css'
import styles from './FerryGuide.module.css'

/** Due strade dal Porto: una si può prendere, per l'altra il carburante non basta. */
const EXAMPLE: FerryMap = {
  fuel: 4,
  start: 'porto',
  end: 'boa',
  stops: [
    { id: 'porto', name: 'Porto', passengers: 0, row: 0, column: 0 },
    { id: 'faro', name: 'Faro', passengers: 3, row: 1, column: -1 },
    { id: 'spiaggia', name: 'Spiaggia', passengers: 6, row: 1, column: 1 },
    { id: 'boa', name: 'Boa', passengers: 0, row: 2, column: 0 },
  ],
  links: [
    { from: 'porto', to: 'faro', cost: 2 },
    { from: 'porto', to: 'spiaggia', cost: 5 },
    { from: 'faro', to: 'boa', cost: 1 },
    { from: 'spiaggia', to: 'boa', cost: 1 },
  ],
}

const VOYAGES = [{ id: 'esempio', route: [EXAMPLE.start], color: '#ff5a5f' }]

const Line = ({ className }: { className: string }) => (
  <svg width="38" height="8" aria-hidden="true">
    <line className={className} x1="4" y1="4" x2="34" y2="4" />
  </svg>
)

/** Il tabellone vero, fermo alla prima mossa, con il significato di ogni segno. */
export const FerryGuide = () => (
  <figure className={styles.guide}>
    <div inert>
      <FerryBoard className={styles.board} map={EXAMPLE} voyages={VOYAGES} onTap={() => {}} />
    </div>
    <figcaption>
      <ul className={styles.legend}>
        <li>
          <span className={styles.sample}>
            <b className={styles.passengers}>3</b>
          </span>
          Passeggeri che salgono
        </li>
        <li>
          <span className={styles.sample}>
            <b className={styles.cost}>2</b>
          </span>
          Carburante che serve
        </li>
        <li>
          <span className={styles.sample}>
            <Line className={board.next} />
          </span>
          Strada che puoi prendere
        </li>
        <li>
          <span className={styles.sample}>
            <Line className={board.tooFar} />
          </span>
          Carburante non basta
        </li>
      </ul>
    </figcaption>
  </figure>
)
