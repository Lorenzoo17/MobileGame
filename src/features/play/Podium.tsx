import { Crown, SmilePlus } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import type { ChallengeEntryDto, ChallengeResultsDto } from '../../../shared/api.ts'
import { useReact } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Coins } from '../../components/Coin.tsx'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import styles from './Podium.module.css'
import { PointsSheet } from './PointsSheet.tsx'
import { Picker } from './StandingsList.tsx'

export const PODIUM = 3

/** Sul palco il primo sta in mezzo, il secondo a sinistra e il terzo a destra. */
const COLUMN = [2, 1, 3]

/** Le reazioni ricevute, in piccolo sul personaggio: "👏🔥 3". */
function Reactions({ entry }: { entry: ChallengeEntryDto }) {
  const emojis = [...new Set(entry.reactions.map((r) => r.emoji))]
  if (emojis.length === 0) return null
  return (
    <span className={styles.reactions}>
      {emojis.slice(0, 3).join('')} {entry.reactions.length}
    </span>
  )
}

/** Vero da quando si vede sopra la barra in basso: prima, l'animazione andrebbe sprecata. */
function useSeen() {
  const ref = useRef<HTMLOListElement>(null)
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && setSeen(true), {
      rootMargin: '0px 0px -120px',
      threshold: 0.45,
    })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return { ref, seen }
}

type Props = {
  /** Finché non arrivano, i gradini restano vuoti. */
  results?: ChallengeResultsDto
  /** Quanti sono nel gruppo: in due il terzo gradino non serve. */
  players: number
}

/** I primi tre di oggi. Toccandoli si vede da dove arrivano i gettoni; agli amici si può reagire. */
export function Podium({ results, players }: Props) {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const { ref, seen } = useSeen()
  const react = useReact(group.id, results?.date ?? '')
  const [pickingId, setPickingId] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const top = results?.entries.slice(0, PODIUM) ?? []
  const picking = top.find((e) => e.player.id === pickingId)
  const open = top.find((e) => e.player.id === openId)
  const myReaction = (entry: ChallengeEntryDto) => entry.reactions.find((r) => r.fromId === me.id)?.emoji

  return (
    <>
      <ol ref={ref} className={styles.podium} data-seen={seen}>
        {COLUMN.slice(0, Math.min(PODIUM, players)).map((column, i) => {
          const entry = top[i]
          const style = { order: column, '--i': i } as CSSProperties
          if (!entry) {
            return (
              <li key={i} className={styles.place} data-place={i + 1} data-free style={style} aria-label={`${i + 1}° posto ancora libero`}>
                <span className={styles.step}>
                  <span className={styles.number}>{i + 1}</span>
                </span>
              </li>
            )
          }
          const { player, position, points } = entry
          const isMe = player.id === me.id
          return (
            <li key={player.id} className={styles.place} data-place={position} style={style}>
              {/* Tutto il gradino apre il calcolo dei gettoni; il pulsante delle reazioni resta sopra. */}
              <button
                type="button"
                className={styles.player}
                aria-label={`${position}° posto, ${isMe ? 'tu' : player.name}: ${points} gettoni`}
                onClick={() => setOpenId(player.id)}
              >
                {position === 1 && <Crown className={styles.crown} size={26} strokeWidth={2.4} aria-hidden="true" />}
                <span className={styles.face}>
                  <Avatar avatar={player.avatar} size={position === 1 ? 66 : 54} />
                  <Reactions entry={entry} />
                </span>
                <span className={styles.name}>{isMe ? 'Tu' : player.name}</span>
                <Coins value={points} size={18} plus className={styles.points} />
              </button>
              <span className={styles.step}>
                <span className={styles.number}>{position}</span>
                {!isMe && (
                  <button
                    type="button"
                    className={styles.react}
                    aria-label={`Reagisci al risultato di ${player.name}`}
                    aria-expanded={pickingId === player.id}
                    onClick={() => setPickingId(pickingId === player.id ? null : player.id)}
                  >
                    {myReaction(entry) ?? <SmilePlus size={22} strokeWidth={2.25} />}
                  </button>
                )}
              </span>
            </li>
          )
        })}
      </ol>
      {picking && (
        <div className={styles.picker}>
          <Picker
            name={picking.player.name}
            current={myReaction(picking)}
            onPick={(emoji) => {
              setPickingId(null)
              react.mutate({ userId: picking.player.id, emoji, myId: me.id })
            }}
          />
        </div>
      )}
      {results && open && <PointsSheet entry={open} results={results} onClose={() => setOpenId(null)} />}
    </>
  )
}
