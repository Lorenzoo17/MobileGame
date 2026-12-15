import {
  Award,
  CalendarCheck,
  Crown,
  Flame,
  Gamepad2,
  Gem,
  Medal,
  Spade,
  Target,
  Ticket,
  Trophy,
  type LucideIcon,
} from 'lucide-react'
import { MEDALS, progressOf, type MedalId, type PlayerStats } from '../../../shared/achievements.ts'
import type { ProfileDto } from '../../../shared/api.ts'
import styles from './Medals.module.css'

const ICONS: Record<MedalId, LucideIcon> = {
  'prima-partita': Gamepad2,
  habitue: Ticket,
  veterano: Medal,
  'prima-vittoria': Trophy,
  asso: Spade,
  perfetto: Target,
  perfezionista: Gem,
  costante: Flame,
  instancabile: CalendarCheck,
  podio: Award,
  're-del-mese': Crown,
}

/** Le medaglie: quelle prese a colori, le altre sbiadite con quanto manca. */
export function Medals({ profile }: { profile: ProfileDto }) {
  const { played, wins, perfect, seasonWins, streak } = profile
  const stats: PlayerStats = { played, wins, perfect, seasonWins, streak, podiums: profile.podiums.length }
  const medals = MEDALS.map((medal) => ({ ...medal, ...progressOf(stats, medal) }))
  const won = medals.filter((m) => m.done).length
  return (
    <section className={styles.section} aria-labelledby="medaglie">
      <header className={styles.header}>
        <h2 id="medaglie">Medaglie</h2>
        <p className={styles.count}>
          {won} su {medals.length}
        </p>
      </header>
      <ul className={styles.grid}>
        {medals.map(({ id, name, how, value, target, done }) => {
          const Icon = ICONS[id]
          return (
            <li key={id} className={done ? `${styles.medal} ${styles.done}` : styles.medal}>
              <span className={styles.icon} aria-hidden="true">
                <Icon size={26} strokeWidth={2.5} />
              </span>
              <span className={styles.name}>{name}</span>
              <span className={styles.how}>{how}</span>
              {done ? (
                <span className="sr-only">Presa</span>
              ) : (
                <span className={styles.progress}>
                  <span className={styles.bar} aria-hidden="true">
                    <span style={{ width: `${(value / target) * 100}%` }} />
                  </span>
                  <span>
                    {value}/{target}
                    <span className="sr-only"> per ora</span>
                  </span>
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
