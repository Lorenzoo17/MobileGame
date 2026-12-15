import type { SeasonInfoDto } from '../../../shared/api.ts'
import { formatNumber } from '../../lib/format.ts'
import styles from './WeekBonus.module.css'

/** Il bonus della settimana: di quanto crescono i punti di tutti i risultati di questi giorni. */
export function WeekBonus({ season }: { season: SeasonInfoDto }) {
  const boss = season.week === 4
  const percent = Math.round((season.multiplier - 1) * 100)
  return (
    <section className={boss ? `${styles.box} ${styles.boss}` : styles.box} aria-label="Bonus della settimana">
      <p className={styles.week}>{boss ? 'Settimana del boss' : `Settimana ${season.week}`}</p>
      <p className={styles.value}>+{formatNumber(percent)}%</p>
      <p className={styles.label}>Bonus</p>
      <p className={styles.note}>per tutti i risultati</p>
    </section>
  )
}
