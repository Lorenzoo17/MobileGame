import { ChevronDown, Play } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import type { TodayDto } from '../../../shared/api.ts'
import { useChallengeResults } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { PlayerLink } from '../profile/PlayerLink.tsx'
import list from './StandingsList.module.css'
import { StandingsList } from './StandingsList.tsx'
import styles from './TodayStandings.module.css'

/** Quanti personaggi stanno nella riga chiusa. */
const PILE = 4

/** La classifica di oggi: chiusa si vede chi c'è e quanti hanno giocato, toccandola si apre l'elenco. */
export function TodayStandings({ today }: { today: TodayDto }) {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const [open, setOpen] = useState(false)
  const { data: results } = useChallengeResults(group.id, today.date, true, open)
  const { members } = group
  const played = members.filter((m) => today.playedIds.includes(m.id))
  const waiting = members.filter((m) => !today.playedIds.includes(m.id))

  return (
    <section className={styles.card} aria-labelledby="classifica-oggi">
      <button type="button" className={styles.toggle} aria-expanded={open} aria-controls="elenco-oggi" onClick={() => setOpen(!open)}>
        <span className={styles.pile} aria-hidden="true">
          {[...played, ...waiting].slice(0, PILE).map((m) => (
            <Avatar key={m.id} avatar={m.avatar} size={34} />
          ))}
        </span>
        <h2 id="classifica-oggi">Classifica di oggi</h2>
        <span className={styles.count}>
          <span aria-hidden="true">
            {played.length}/{members.length}
          </span>
          <span className="sr-only">
            Hanno giocato in {played.length} su {members.length}
          </span>
        </span>
        <ChevronDown className={styles.arrow} size={22} strokeWidth={2.75} aria-hidden="true" />
      </button>
      {open && (
        <div id="elenco-oggi">
          {results && (
            <StandingsList results={results}>
              {waiting.map((member) => (
                <li key={member.id} className={list.item}>
                  <div className={list.row}>
                    <span className={list.position}>–</span>
                    <PlayerLink player={member} className={list.open}>
                      <Avatar avatar={member.avatar} size={38} />
                      <span>
                        <span className={list.name}>{member.id === me.id ? `${member.name} · Tu` : member.name}</span>
                        {member.id !== me.id && <span className={list.detail}>Deve ancora giocare</span>}
                      </span>
                    </PlayerLink>
                    {member.id === me.id && (
                      <Link to={`sfide/${today.date}/gioca`} className={styles.play}>
                        <Play size={18} strokeWidth={2.75} aria-hidden="true" />
                        Gioca
                      </Link>
                    )}
                  </div>
                </li>
              ))}
            </StandingsList>
          )}
          {results && !results.closed && played.length > 0 && <p className={styles.note}>I gettoni di oggi possono ancora salire.</p>}
        </div>
      )}
    </section>
  )
}
