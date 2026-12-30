import { useState } from 'react'
import type { MyMonthDto } from '../../../shared/api.ts'
import { useChallengeResults, useToday } from '../../api/hooks.ts'
import { Coins } from '../../components/Coin.tsx'
import { Sheet } from '../../components/Sheet.tsx'
import { formatLongDay } from '../../lib/format.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import styles from './MyCoins.module.css'
import { PointsLines, PointsNote } from './PointsLines.tsx'
import sheet from './PointsSheet.module.css'
import { useRising } from './useRising.ts'

/** Da dove arrivano: l'ultima partita voce per voce, poi il resto del mese. */
function Explanation({ month }: { month: MyMonthDto }) {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const { data: results } = useChallengeResults(group.id, month.lastDay ?? '', !!month.lastDay)
  const entry = results?.entries.find((e) => e.player.id === me.id)
  if (!month.lastDay) {
    return (
      <>
        <p>Questo mese non ne hai ancora: gioca la sfida di oggi per i primi.</p>
        <PointsNote open={false} />
      </>
    )
  }
  if (!results || !entry) return null
  const others = month.played - 1
  return (
    <>
      <p className={styles.last}>
        <strong>{formatLongDay(results.date)}</strong> · {results.game.name}
      </p>
      <ul className={sheet.lines}>
        <PointsLines entry={entry} results={results} />
        <li className={sheet.line}>
          <span className={sheet.label}>Guadagnati</span>
          <Coins value={entry.points} plus className={sheet.value} />
        </li>
      </ul>
      <ul className={sheet.lines}>
        {others > 0 && (
          <li className={sheet.line}>
            <span className={sheet.label}>{others === 1 ? 'L’altra sfida del mese' : `Le altre ${others} sfide del mese`}</span>
            <Coins value={month.points - entry.points} plus className={sheet.value} />
          </li>
        )}
        <li className={`${sheet.line} ${sheet.total}`}>
          <span className={sheet.label}>Totale del mese</span>
          <Coins value={month.points} size={28} className={sheet.sum} />
        </li>
      </ul>
      <PointsNote open={!results.closed} />
    </>
  )
}

/** Il totale nella testata: dopo una partita sale contando, e il gettone fa un salto. */
function Total({ id, value }: { id: string; value: number }) {
  const { now, rising } = useRising(id, value)
  return <Coins value={now} size={24} className={rising ? styles.rising : undefined} />
}

/** I propri gettoni del mese, nella testata: toccandoli si vede come sono stati guadagnati. */
export function MyCoins() {
  const group = useOpenGroup()
  const month = useToday(group.id).data?.month
  const [open, setOpen] = useState(false)
  // Pronti prima del tocco: così la finestra si apre già piena.
  useChallengeResults(group.id, month?.lastDay ?? '', !!month?.lastDay)
  if (!month) return null
  return (
    <>
      <button type="button" className={styles.coins} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Total id={group.id} value={month.points} />
        <span className="sr-only"> questo mese. Vedi come li hai guadagnati</span>
      </button>
      {open && (
        <Sheet title="I tuoi gettoni" onClose={() => setOpen(false)}>
          <Explanation month={month} />
        </Sheet>
      )}
    </>
  )
}
