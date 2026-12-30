import { CalendarDays, CircleHelp } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import type { LeaderboardDto, SeasonChoice } from '../../../shared/api.ts'
import { BEAT_COINS, MULTIPLIERS, PLAY_COINS } from '../../../shared/season.ts'
import { useLeaderboard } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Coins } from '../../components/Coin.tsx'
import { LoadError, Loading } from '../../components/Page.tsx'
import { Segmented } from '../../components/Segmented.tsx'
import { Sheet } from '../../components/Sheet.tsx'
import { capital, formatMonth, formatNumber } from '../../lib/format.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { PlayerLink } from '../profile/PlayerLink.tsx'
import { lineStyles } from './colors.ts'
import styles from './LeaderboardPage.module.css'
import { SeasonCalendar } from './SeasonCalendar.tsx'
import { SeasonSummary } from './SeasonSummary.tsx'
import { Trend } from './Trend.tsx'

const SEASONS = [
  { value: 'current', label: 'Questo mese' },
  { value: 'previous', label: 'Mese scorso' },
] as const

type StandingsProps = { board: LeaderboardDto; selected: string; onSelect: (id: string) => void }

/** La classifica del mese. Toccando una riga si sceglie di chi vedere l'andamento; dal personaggio si va al profilo. */
function Standings({ board, selected, onSelect }: StandingsProps) {
  const me = useCurrentUser()
  const [explaining, setExplaining] = useState(false)
  return (
    <section className={styles.card} aria-labelledby="classifica">
      <header className={styles.cardHeader}>
        <h2 id="classifica">{board.final ? 'Classifica finale' : 'Classifica'}</h2>
        <button type="button" className={styles.explain} onClick={() => setExplaining(true)}>
          Gettoni
          <CircleHelp size={20} strokeWidth={2.3} aria-hidden="true" />
        </button>
      </header>
      <ol>
        {board.standings.map(({ player, position, points, daysPlayed }) => (
          <li key={player.id} className={player.id === selected ? `${styles.row} ${styles.selected}` : styles.row}>
            {/* Senza nemmeno una sfida non c'è un piazzamento da mostrare. */}
            <span className={styles.position}>{daysPlayed > 0 ? `${position}°` : '–'}</span>
            <PlayerLink player={player} className={styles.avatar}>
              <Avatar avatar={player.avatar} size={42} />
            </PlayerLink>
            <button type="button" className={styles.pick} aria-pressed={player.id === selected} onClick={() => onSelect(player.id)}>
              <span className={styles.name}>{player.id === me.id ? `${player.name} · Tu` : player.name}</span>
              <span className={styles.detail}>{daysPlayed === 1 ? '1 sfida' : `${daysPlayed} sfide`}</span>
            </button>
            <Coins value={points} size={24} className={styles.points} />
          </li>
        ))}
      </ol>
      {explaining && (
        <Sheet title="Come si contano" onClose={() => setExplaining(false)}>
          <p>Contano gli amici che batti, non il punteggio del gioco: così ogni gioco vale uguale.</p>
          <ul className={styles.how}>
            <li>
              <strong>Partita giocata</strong> {PLAY_COINS} gettoni, comunque vada. Chi abbandona non prende niente.
            </li>
            <li>
              <strong>Amici battuti</strong> {BEAT_COINS} gettoni ciascuno. Vale il migliore dei due tentativi.
            </li>
            <li>
              <strong>Settimana</strong> Moltiplica tutto, e più il mese va avanti più vale:{' '}
              {MULTIPLIERS.map((m) => `×${formatNumber(m)}`).join(', ')}.
            </li>
          </ul>
          <p>
            Per esempio, 2 amici battuti nell’ultima settimana sono ({PLAY_COINS} + {2 * BEAT_COINS}) × {formatNumber(MULTIPLIERS[3])}, cioè{' '}
            {Math.round((PLAY_COINS + 2 * BEAT_COINS) * MULTIPLIERS[3])} gettoni.
          </p>
          <p>Ogni gruppo ha i suoi gettoni, e il primo del mese si riparte da zero.</p>
        </Sheet>
      )}
    </section>
  )
}

export function LeaderboardPage() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  // Nell'indirizzo, così il confronto di una vecchia sfida può aprire la stagione giusta, e Oggi il calendario.
  const [params, setParams] = useSearchParams()
  const season: SeasonChoice = params.get('stagione') === 'precedente' ? 'previous' : 'current'
  const calendar = params.has('calendario')
  const go = (choice: SeasonChoice, open: boolean) => {
    const next = new URLSearchParams()
    if (choice === 'previous') next.set('stagione', 'precedente')
    if (open) next.set('calendario', '')
    setParams(next, { replace: true })
  }
  const { data: board, error, refetch } = useLeaderboard(group.id, season)
  const [chosen, setChosen] = useState<string | null>(null)

  const players = board?.standings.map((s) => s.player) ?? []
  // Si parte da sé; chi non c'era (nella stagione scorsa) parte dal primo.
  const selected = [chosen, me.id].find((id) => players.some((p) => p.id === id)) ?? players[0]?.id ?? ''
  // I colori seguono l'ordine di arrivo nel gruppo, non la classifica; in fondo chi non c'è più.
  const ids = [...new Set([...group.members.map((m) => m.id), ...players.map((p) => p.id)])]

  return (
    <>
      <header className={styles.header}>
        <div>
          <h1>Stagione</h1>
          <p className={styles.dates}>{board ? capital(formatMonth(board.id)) : ' '}</p>
        </div>
        <button type="button" className={styles.calendar} aria-label="Calendario e mese scorso" onClick={() => go(season, true)}>
          <CalendarDays size={24} strokeWidth={2.3} />
        </button>
      </header>

      {board && board.challengesPlayed > 0 && (
        <>
          <Standings board={board} selected={selected} onSelect={setChosen} />
          <Trend
            // Un mese diverso ricomincia dall'ultimo giorno.
            key={board.id}
            board={board}
            players={players}
            lines={lineStyles(ids, me.id, group.color)}
            selected={selected}
            onSelect={setChosen}
          />
        </>
      )}
      {board?.challengesPlayed === 0 && (
        <p className={styles.card}>
          {season === 'current' ? 'Per ora siete tutti alla pari: la prima sfida apre la stagione.' : 'Il mese scorso non avete giocato.'}
        </p>
      )}
      {board && <SeasonSummary board={board} />}
      {!board && (error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />)}

      {calendar && (
        <Sheet title="Calendario" onClose={() => go(season, false)}>
          <Segmented label="Stagione" value={season} options={SEASONS} onChange={(choice) => go(choice, true)} />
          {board ? <SeasonCalendar board={board} groupId={group.id} /> : <Loading />}
        </Sheet>
      )}
    </>
  )
}
