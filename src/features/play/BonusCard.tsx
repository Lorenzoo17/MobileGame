import { multiplierOf, nextWeekStart } from '../../../shared/season.ts'
import type { TodayDto } from '../../../shared/api.ts'
import { Coin } from '../../components/Coin.tsx'
import { formatNumber } from '../../lib/format.ts'
import styles from './BonusCard.module.css'

/** Quando cambia: "Dall’8 diventa ×1,25", o fino a quando dura l'ultimo. */
function changeText({ date, season }: TodayDto) {
  const next = nextWeekStart(date)
  if (!next) return `Fino al ${Number(season.endDate.slice(8))}, poi si riparte`
  const day = Number(next.slice(8))
  return `${day === 8 ? 'Dall’' : 'Dal '}${day} diventa ×${formatNumber(multiplierOf(next))}`
}

/** Quanto valgono i gettoni in questi giorni. */
export const BonusCard = ({ today }: { today: TodayDto }) => (
  <section className={styles.card} aria-labelledby="moltiplicatore">
    <strong className={styles.value}>
      <span className={styles.coin}>
        <Coin size={38} />
      </span>
      ×{formatNumber(today.season.multiplier)}
    </strong>
    <h2 id="moltiplicatore">Moltiplicatore dei gettoni</h2>
    <p>{changeText(today)}</p>
  </section>
)
