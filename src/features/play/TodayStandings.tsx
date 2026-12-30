import type { TodayDto } from '../../../shared/api.ts'
import { useChallengeResults } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { capital, formatMissing } from '../../lib/format.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { Podium, PODIUM } from './Podium.tsx'
import { StandingsList } from './StandingsList.tsx'
import styles from './TodayStandings.module.css'

/** Quanti personaggi stanno accanto a "Manca Luca". */
const PILE = 3

/** La classifica di oggi: i primi tre sul podio, gli altri in fila, e in fondo chi deve ancora giocare. */
export function TodayStandings({ today }: { today: TodayDto }) {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const { data: results } = useChallengeResults(group.id, today.date, true, true)
  const { members } = group
  const waiting = members.filter((m) => !today.playedIds.includes(m.id))
  const played = members.length - waiting.length
  const missing = waiting.length > 0 && capital(formatMissing(waiting, me.id))
  const note =
    played === 0
      ? 'Non ha ancora giocato nessuno: il podio è libero.'
      : today.closed
        ? null
        : missing
          ? `${missing}: i gettoni di oggi possono ancora salire.`
          : 'I gettoni di oggi possono ancora salire.'

  return (
    <section className={styles.card} aria-labelledby="classifica-oggi">
      <header className={styles.header}>
        <h2 id="classifica-oggi">Classifica di oggi</h2>
        <span className={styles.count}>
          <span aria-hidden="true">
            {played}/{members.length}
          </span>
          <span className="sr-only">
            Hanno giocato in {played} su {members.length}
          </span>
        </span>
      </header>
      <Podium results={results} players={members.length} />
      {results && results.entries.length > PODIUM && (
        <div className={styles.rest}>
          <StandingsList results={results} from={PODIUM} />
        </div>
      )}
      {note && (
        <div className={styles.note}>
          {played > 0 && waiting.length > 0 && (
            <span className={styles.pile} aria-hidden="true">
              {waiting.slice(0, PILE).map((m) => (
                <Avatar key={m.id} avatar={m.avatar} size={30} />
              ))}
            </span>
          )}
          <p>{note}</p>
        </div>
      )}
    </section>
  )
}
