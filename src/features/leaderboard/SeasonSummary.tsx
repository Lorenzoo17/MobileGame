import type { LeaderboardDto } from '../../../shared/api.ts'
import { formatMonth, formatNames } from '../../lib/format.ts'
import styles from './SeasonSummary.module.css'

/** Il riepilogo del bancone, salvato a fine mese. */
export function SeasonSummary({ board }: { board: LeaderboardDto }) {
  const { summary } = board
  if (!summary) return null
  // Chi c'è stato più spesso: a pari presenze, tutti.
  const most = Math.max(0, ...board.standings.map((s) => s.daysPlayed))
  const regulars = board.standings.filter((s) => s.daysPlayed === most && most > 0).map((s) => s.player.name)
  const facts = [
    { label: 'Sfide', value: summary.challenges },
    { label: 'Partite', value: summary.plays },
    { label: 'Perfette', value: summary.perfect },
    { label: 'Giocatori', value: summary.players },
  ]
  return (
    <section className={styles.box} aria-labelledby="riepilogo">
      <h2 id="riepilogo">Il bancone a {formatMonth(board.id).split(' ')[0]}</h2>
      <dl className={styles.facts}>
        {facts.map(({ label, value }) => (
          <div key={label}>
            <dd>{value}</dd>
            <dt>{label}</dt>
          </div>
        ))}
      </dl>
      {regulars.length > 0 && (
        <p className={styles.note}>
          {regulars.length === 1 ? 'Più presente' : 'Più presenti'}: {formatNames(regulars)}, {most === 1 ? '1 sfida' : `${most} sfide`}
        </p>
      )}
    </section>
  )
}
