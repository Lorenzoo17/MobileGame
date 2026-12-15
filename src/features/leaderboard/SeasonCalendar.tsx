import { Swords } from 'lucide-react'
import { Link, useLocation } from 'react-router'
import type { LeaderboardDto } from '../../../shared/api.ts'
import styles from './SeasonCalendar.module.css'

const WEEKDAYS = ['L', 'M', 'M', 'G', 'V', 'S', 'D']
const dayMonth = new Intl.DateTimeFormat('it', { day: 'numeric', month: 'long', timeZone: 'UTC' })

/** Tutti i giorni della stagione, da startDate a endDate. */
function datesOf(start: string, end: string) {
  const dates: string[] = []
  for (let t = Date.parse(start); t <= Date.parse(end); t += 86_400_000) dates.push(new Date(t).toISOString().slice(0, 10))
  return dates
}

/** 0 = lunedì: le settimane del calendario partono da lì. */
const weekdayOf = (date: string) => (new Date(date).getUTCDay() + 6) % 7

/**
 * Il mese a colpo d'occhio: i giorni in cui hai giocato, quelli giocati dagli altri e la settimana del boss.
 * Toccando un giorno giocato si rivedono i risultati; oggi, se non hai ancora giocato, si va alla sfida.
 */
export function SeasonCalendar({ board, groupId }: { board: LeaderboardDto; groupId: string }) {
  const { pathname, search } = useLocation()
  const played = new Map(board.days.map((d) => [d.date, d]))
  const home = `/gruppi/${groupId}`
  const dates = datesOf(board.startDate, board.endDate)
  return (
    <section className={styles.section} aria-labelledby="calendario">
      <h2 id="calendario">Calendario</h2>
      <div className={styles.grid} role="list">
        {WEEKDAYS.map((name, i) => (
          <span key={i} className={styles.weekday} aria-hidden="true">
            {name}
          </span>
        ))}
        {dates.map((date, i) => {
          const day = played.get(date)
          const boss = date >= board.bossStartDate
          const classes = [
            styles.day,
            day?.mine && styles.mine,
            day && !day.mine && styles.others,
            boss && styles.boss,
            date === board.today && styles.today,
            date > board.today && styles.future,
          ]
          const label = `${dayMonth.format(Date.parse(date))}: ${
            day?.mine ? 'hai giocato' : day ? `hanno giocato in ${day.players}` : date > board.today ? 'deve ancora venire' : 'nessuna partita'
          }${boss ? ', settimana del boss' : ''}`
          const className = classes.filter(Boolean).join(' ')
          const style = i === 0 ? { gridColumnStart: weekdayOf(date) + 1 } : undefined
          if (!day || date > board.today) {
            return (
              <span key={date} role="listitem" aria-label={label} className={className} style={style}>
                {Number(date.slice(8))}
              </span>
            )
          }
          const playToday = date === board.today && !day.mine
          return (
            <span key={date} role="listitem" className={styles.cell} style={style}>
              <Link
                to={playToday ? home : `${home}/sfide/${date}`}
                state={playToday ? undefined : { back: pathname + search }}
                aria-label={`${label}. ${playToday ? 'Vai alla sfida di oggi' : 'Vedi i risultati'}`}
                className={`${className} ${styles.link}`}
                viewTransition
              >
                {Number(date.slice(8))}
              </Link>
            </span>
          )
        })}
      </div>
      <ul className={styles.legend} aria-hidden="true">
        <li>
          <span className={`${styles.key} ${styles.mine}`} /> hai giocato
        </li>
        <li>
          <span className={`${styles.key} ${styles.others}`} /> solo gli altri
        </li>
        <li>
          <span className={`${styles.key} ${styles.boss}`} /> boss
        </li>
      </ul>
      <Boss board={board} />
    </section>
  )
}

/** Per ora solo l'idea: periodo, obiettivo e premio. La sfida al boss arriverà dopo i minigiochi. */
function Boss({ board }: { board: LeaderboardDto }) {
  const from = dayMonth.format(Date.parse(board.bossStartDate))
  const to = dayMonth.format(Date.parse(board.endDate))
  return (
    <div className={styles.bossCard}>
      <p className={styles.bossTitle}>
        <Swords size={20} strokeWidth={2.5} aria-hidden="true" /> Settimana del boss
        <span className={styles.soon}>In arrivo</span>
      </p>
      <p className={styles.bossDates}>
        Dal {from} al {to}
      </p>
      <dl className={styles.bossFacts}>
        <dt>Obiettivo</dt>
        <dd>Batterlo tutti insieme: ogni punto del bancone lo colpisce.</dd>
        <dt>Premio</dt>
        <dd>L’icona del boss per il tuo personaggio.</dd>
      </dl>
    </div>
  )
}
