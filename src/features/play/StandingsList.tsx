import { SmilePlus } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { REACTIONS, type ChallengeEntryDto, type ChallengeResultsDto, type ReactionEmoji } from '../../../shared/api.ts'
import { useReact } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Coins } from '../../components/Coin.tsx'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { precisionText } from './games/words.ts'
import { PointsSheet } from './PointsSheet.tsx'
import styles from './StandingsList.module.css'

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

type PickerProps = { name: string; current?: ReactionEmoji; onPick: (emoji: ReactionEmoji | null) => void }
const Picker = ({ name, current, onPick }: PickerProps) => (
  <div className={styles.picker} role="group" aria-label={`Reazione al risultato di ${name}`}>
    {REACTIONS.map((emoji) => (
      <button key={emoji} type="button" aria-pressed={emoji === current} onClick={() => onPick(emoji === current ? null : emoji)}>
        {emoji}
      </button>
    ))}
  </div>
)

type Props = {
  results: ChallengeResultsDto
  /** Le righe di chi non ha ancora giocato, in fondo. */
  children?: ReactNode
}

/** La classifica di una giornata. Toccando una riga si vede da dove arrivano i gettoni; agli amici si può reagire. */
export function StandingsList({ results, children }: Props) {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const react = useReact(group.id, results.date)
  const [picking, setPicking] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  // Sempre con i dati aggiornati: se nel frattempo qualcuno gioca, i numeri cambiano anche nella finestra.
  const open = results.entries.find((e) => e.player.id === openId)

  return (
    <>
      <ol>
        {results.entries.map((entry) => {
          const { player, position, accuracy, points, forfeit } = entry
          const isMe = player.id === me.id
          const current = entry.reactions.find((r) => r.fromId === me.id)?.emoji
          return (
            <li key={player.id} className={styles.item}>
              <div className={styles.row}>
                <span className={styles.position}>{position}°</span>
                {/* Tutta la riga apre il calcolo dei gettoni; il pulsante delle reazioni resta sopra. */}
                <button
                  type="button"
                  className={styles.open}
                  aria-label={`${isMe ? 'I tuoi gettoni' : `Gettoni di ${player.name}`}: ${points}`}
                  onClick={() => setOpenId(player.id)}
                >
                  <Avatar avatar={player.avatar} size={38} />
                  <span>
                    <span className={styles.name}>{isMe ? `${player.name} · Tu` : player.name}</span>
                    <span className={styles.detail}>{precisionText(accuracy, forfeit)}</span>
                  </span>
                </button>
                {!isMe && (
                  <button
                    type="button"
                    className={styles.react}
                    aria-label={`Reagisci al risultato di ${player.name}`}
                    aria-expanded={picking === player.id}
                    onClick={() => setPicking(picking === player.id ? null : player.id)}
                  >
                    {current ?? <SmilePlus size={22} strokeWidth={2.25} />}
                  </button>
                )}
                <Coins value={points} plus className={styles.points} />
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
        {children}
      </ol>
      {open && <PointsSheet entry={open} results={results} onClose={() => setOpenId(null)} />}
    </>
  )
}
