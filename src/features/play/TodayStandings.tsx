import { SmilePlus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { REACTIONS, type ChallengeEntryDto, type ReactionEmoji, type TodayDto } from '../../../shared/api.ts'
import { useChallengeResults, useReact } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { clientGame } from './games/registry.ts'
import { PointsSheet } from './PointsSheet.tsx'
import styles from './TodayStandings.module.css'

/** Le reazioni ricevute, raggruppate: "👏 2". */
function Chips({ entry, myId }: { entry: ChallengeEntryDto; myId: string }) {
  const counts = Map.groupBy(entry.reactions, (r) => r.emoji)
  if (counts.size === 0) return null
  return (
    <ul className={styles.chips} aria-label="Reazioni">
      {[...counts].map(([emoji, list]) => (
        <li key={emoji} className={list.some((r) => r.fromId === myId) ? `${styles.chip} ${styles.chipMine}` : styles.chip}>
          {emoji} {list.length}
        </li>
      ))}
    </ul>
  )
}

function Picker({ name, current, onPick }: { name: string; current?: ReactionEmoji; onPick: (emoji: ReactionEmoji | null) => void }) {
  return (
    <div className={styles.picker} role="group" aria-label={`Reazione al risultato di ${name}`}>
      {REACTIONS.map((emoji) => (
        <button
          key={emoji}
          type="button"
          aria-pressed={emoji === current}
          onClick={() => onPick(emoji === current ? null : emoji)}
        >
          {emoji}
        </button>
      ))}
    </div>
  )
}

/** La classifica della sfida di oggi, con le reazioni ai risultati degli amici. */
export function TodayStandings({ today }: { today: TodayDto }) {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const { data: results } = useChallengeResults(group.id, today.date, true, true)
  const react = useReact(group.id, today.date)
  const [picking, setPicking] = useState<string | null>(null)
  const [open, setOpen] = useState<ChallengeEntryDto | null>(null)
  const game = clientGame(today.game.id)
  if (today.playedIds.length === 0) return null

  return (
    <section className={styles.section} aria-labelledby="classifica-oggi">
      <header className={styles.header}>
        <h2 id="classifica-oggi">Classifica di oggi</h2>
        <Link to="classifica" className={styles.all}>
          Del mese
        </Link>
      </header>
      <ol>
        {results?.entries.map((entry) => {
          const { player, position, score, points } = entry
          const isMe = player.id === me.id
          const current = entry.reactions.find((r) => r.fromId === me.id)?.emoji
          return (
            <li key={player.id} className={isMe ? `${styles.item} ${styles.mine}` : styles.item}>
              <div className={styles.row}>
                <span className={styles.position}>{position}</span>
                {/* Tutta la riga apre il dettaglio dei punti; il pulsante delle reazioni resta sopra. */}
                <button
                  type="button"
                  className={styles.open}
                  aria-label={`${isMe ? 'I tuoi punti' : `Punti di ${player.name}`}: ${points}`}
                  onClick={() => setOpen(entry)}
                >
                  <Avatar avatar={player.avatar} size={36} />
                  <span>
                    <span className={styles.name}>{player.name}</span>
                    <span className={styles.detail}>{game?.describeScore(score) ?? score}</span>
                  </span>
                </button>
                {isMe ? (
                  <span />
                ) : (
                  <button
                    type="button"
                    className={current ? `${styles.react} ${styles.reacted}` : styles.react}
                    aria-label={`Reagisci al risultato di ${player.name}`}
                    aria-expanded={picking === player.id}
                    onClick={() => setPicking(picking === player.id ? null : player.id)}
                  >
                    {current ?? <SmilePlus size={22} strokeWidth={2.25} />}
                  </button>
                )}
                <span className={styles.points}>+{points}</span>
              </div>
              <Chips entry={entry} myId={me.id} />
              {picking === player.id && (
                <Picker
                  name={player.name}
                  current={current}
                  onPick={(emoji) => {
                    setPicking(null)
                    react.mutate({ userId: player.id, emoji, myId: me.id })
                  }}
                />
              )}
            </li>
          )
        })}
      </ol>
      {open && results && (
        <PointsSheet
          // Con i dati aggiornati: se nel frattempo qualcuno gioca, i numeri si aggiornano anche qui.
          entry={results.entries.find((e) => e.player.id === open.player.id) ?? open}
          results={results}
          onClose={() => setOpen(null)}
        />
      )}
    </section>
  )
}
