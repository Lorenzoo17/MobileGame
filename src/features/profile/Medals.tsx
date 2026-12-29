import { Award, CalendarCheck, Crown, Flame, Gamepad2, Gem, Medal, Spade, Target, Ticket, Trophy, type LucideIcon } from 'lucide-react'
import { useState } from 'react'
import { MEDALS, progressOf, type MedalId, type PlayerStats } from '../../../shared/achievements.ts'
import type { ProfileDto } from '../../../shared/api.ts'
import { Sheet } from '../../components/Sheet.tsx'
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

const UNITS: Record<keyof PlayerStats, string> = {
  played: 'partite',
  wins: 'vittorie',
  perfect: 'perfette',
  podiums: 'podi',
  seasonWins: 'stagioni',
  streak: 'giorni',
}

/** Quante se ne vedono nel profilo, senza aprire l'elenco. */
const SHOWN = 4

function medalsOf(profile: ProfileDto) {
  const { played, wins, perfect, seasonWins, streak, streakNow } = profile
  const stats: PlayerStats = { played, wins, perfect, seasonWins, streak, podiums: profile.podiums.length }
  return MEDALS.map((medal) => {
    const progress = progressOf(stats, medal)
    // Una serie interrotta riparte da capo: quanto manca lo dice quella in corso.
    return { ...medal, ...progress, value: medal.stat === 'streak' && !progress.done ? streakNow : progress.value }
  })
}

type MedalState = ReturnType<typeof medalsOf>[number]

const Token = ({ medal: { id, done } }: { medal: MedalState }) => {
  const Icon = ICONS[id]
  return (
    <span className={done ? styles.token : `${styles.token} ${styles.missing}`} aria-hidden="true">
      <Icon size={26} strokeWidth={2.4} />
    </span>
  )
}

const Bar = ({ value, target }: MedalState) => (
  <span className={styles.bar} aria-hidden="true">
    <span style={{ width: `${(value / target) * 100}%` }} />
  </span>
)

/** Le ultime medaglie prese e la più vicina; toccando si aprono tutte, con quanto manca a ognuna. */
export function Medals({ profile }: { profile: ProfileDto }) {
  const [open, setOpen] = useState(false)
  const medals = medalsOf(profile)
  const won = medals.filter((m) => m.done)
  const missing = medals.filter((m) => !m.done).toSorted((a, b) => b.value / b.target - a.value / a.target)
  const shown = [...won.slice(-SHOWN), ...missing].slice(0, SHOWN)
  const next = missing[0]

  return (
    <section className={styles.section} aria-labelledby="medaglie">
      <header className={styles.header}>
        <h2 id="medaglie">Medaglie</h2>
        <p className={styles.count}>
          <Medal size={18} strokeWidth={2.5} aria-hidden="true" />
          {won.length} su {medals.length}
        </p>
      </header>
      <ul className={styles.shown}>
        {shown.map((medal) => (
          <li key={medal.id}>
            <Token medal={medal} />
            <span className={styles.name}>{medal.name}</span>
            {!medal.done && <span className="sr-only">Da prendere</span>}
          </li>
        ))}
      </ul>
      {next && (
        <div className={styles.next}>
          <p>
            <span>{next.name}</span>
            <span>
              {next.value}/{next.target} {UNITS[next.stat]}
            </span>
          </p>
          <Bar {...next} />
        </div>
      )}
      <button type="button" className={styles.all} onClick={() => setOpen(true)}>
        Vedi tutte le medaglie
      </button>

      {open && (
        <Sheet title="Medaglie" onClose={() => setOpen(false)}>
          <ul className={styles.list}>
            {medals.map((medal) => (
              <li key={medal.id}>
                <Token medal={medal} />
                <span className={styles.about}>
                  <span className={styles.name}>{medal.name}</span>
                  <span className={styles.how}>{medal.how}</span>
                  {!medal.done && <Bar {...medal} />}
                </span>
                <span className={styles.state}>{medal.done ? 'Presa' : `${medal.value}/${medal.target}`}</span>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </section>
  )
}
