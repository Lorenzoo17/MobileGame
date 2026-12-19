import { Timer } from 'lucide-react'
import { idealCut, type Cake } from '../../../../shared/slice.ts'
import { CakeBoard } from './CakeBoard.tsx'
import styles from './SliceGuide.module.css'

/** Una torta qualunque: la guida non dice quali dolci arriveranno. */
const EXAMPLE: Cake = { kind: 'torta', portion: [1, 4] }
const CUT = idealCut(EXAMPLE, 160)

/** Lo schemino delle regole: tagli, confermi, scopri la fetta; e il tempo corre. */
export const SliceGuide = () => (
  <figure className={styles.guide}>
    <ol className={styles.steps}>
      <li>
        <div inert className={styles.picture}>
          <CakeBoard cake={EXAMPLE} label="Un taglio disegnato sulla torta" editing={{ cut: CUT, onChange: () => {} }} />
        </div>
        <span>Trascina per tagliare</span>
      </li>
      <li>
        <div inert className={styles.picture}>
          <CakeBoard cake={EXAMPLE} label="La fetta tagliata: un quarto" reveal={CUT} />
        </div>
        <span>Conferma</span>
      </li>
      <li>
        <div className={styles.clock} aria-hidden="true">
          <Timer size={44} strokeWidth={2.4} />
        </div>
        <span>Sempre meno tempo</span>
      </li>
    </ol>
  </figure>
)
