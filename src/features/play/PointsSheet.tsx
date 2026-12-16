import { X } from 'lucide-react'
import { useEffect, useRef } from 'react'
import type { ChallengeEntryDto, ChallengeResultsDto } from '../../../shared/api.ts'
import { BEAT_POINTS, PLAY_POINTS, weekOf } from '../../../shared/season.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { formatNames, formatNumber } from '../../lib/format.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { PlayerLink } from '../profile/PlayerLink.tsx'
import { scoreText } from './games/registry.ts'
import styles from './PointsSheet.module.css'

const WEEK_NAMES = ['della prima settimana', 'della seconda settimana', 'della terza settimana', 'della settimana del boss']

type Props = { entry: ChallengeEntryDto; results: ChallengeResultsDto; onClose: () => void }

/**
 * Il risultato di una persona nella sfida del giorno, aperto toccando la sua riga in classifica:
 * il personaggio (da lì si va al profilo) e come sono venuti fuori i punti.
 */
export function PointsSheet({ entry, results, onClose }: Props) {
  const me = useCurrentUser()
  const ref = useRef<HTMLDialogElement>(null)
  const isMe = entry.player.id === me.id
  // Battuti: chi ha fatto peggio (a pari punteggio e spareggio si resta pari, nessuno batte nessuno).
  const beaten = results.entries.filter((e) => e.position > entry.position).map((e) => (e.player.id === me.id ? 'te' : e.player.name))
  const base = PLAY_POINTS + BEAT_POINTS * entry.beaten
  const bonus = entry.points - base

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => dialog?.close()
  }, [])

  const lines = entry.forfeit
    ? [
        {
          label: isMe ? 'Hai abbandonato a metà' : 'Ha abbandonato a metà',
          detail: 'La sfida è persa: zero punti.',
          value: 0,
        },
      ]
    : [
        {
          label: isMe ? 'Hai giocato' : 'Ha giocato',
          detail: null,
          value: PLAY_POINTS,
        },
        {
          label:
            entry.beaten === 0
              ? 'Nessun amico battuto'
              : `${isMe ? 'Hai' : 'Ha'} battuto ${entry.beaten === 1 ? '1 amico' : `${entry.beaten} amici`}`,
          detail: beaten.length > 0 ? formatNames(beaten) : null,
          value: BEAT_POINTS * entry.beaten,
        },
        ...(results.multiplier > 1
          ? [
              {
                label: `Bonus ${WEEK_NAMES[weekOf(results.date) - 1]}`,
                detail: `×${formatNumber(results.multiplier)} sui punti del giorno`,
                value: bonus,
              },
            ]
          : []),
      ]

  return (
    <dialog
      ref={ref}
      className={styles.sheet}
      aria-labelledby="punti-titolo"
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      // Toccando fuori dalla finestra (sullo sfondo scuro) si chiude.
      onClick={(event) => event.target === ref.current && onClose()}
    >
      <div className={styles.content}>
        <button type="button" className={styles.close} aria-label="Chiudi" onClick={onClose}>
          <X size={24} strokeWidth={2.75} />
        </button>

        <header className={styles.who}>
          {/* Anche il personaggio porta al profilo; per la tastiera basta il link sotto. */}
          <PlayerLink player={entry.player} decorative>
            <Avatar avatar={entry.player.avatar} size={88} />
          </PlayerLink>
          <h2 id="punti-titolo">{isMe ? 'Il tuo risultato' : entry.player.name}</h2>
          <p className={styles.result}>
            {entry.position}° su {results.entries.length} · {scoreText(results.game.id, entry.score, entry.forfeit)} · precisione{' '}
            {entry.accuracy}%
          </p>
          <PlayerLink
            player={entry.player}
            className={styles.profile}
            label={isMe ? 'Vedi il tuo profilo' : `Vedi il profilo di ${entry.player.name}`}
          >
            {isMe ? 'Vedi il tuo profilo' : 'Vedi il profilo'}
          </PlayerLink>
        </header>

        <section aria-labelledby="punti-calcolo">
          <h3 id="punti-calcolo" className={styles.heading}>
            Come sono arrivati i punti
          </h3>
          <ul className={styles.lines}>
            {lines.map(({ label, detail, value }) => (
              <li key={label} className={styles.line}>
                <span>
                  <span className={styles.label}>{label}</span>
                  {detail && <span className={styles.detail}>{detail}</span>}
                </span>
                <span className={styles.value}>+{value}</span>
              </li>
            ))}
            <li className={`${styles.line} ${styles.total}`}>
              <span className={styles.label}>Totale</span>
              <span className={styles.value}>+{entry.points}</span>
            </li>
          </ul>
          {!results.closed && results.waiting.length > 0 && (
            <p className={styles.note}>La giornata è ancora aperta: se chi manca fa peggio, i punti salgono.</p>
          )}
        </section>
      </div>
    </dialog>
  )
}
