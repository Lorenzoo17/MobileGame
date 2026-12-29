import { Award, History, Pencil, Trophy } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import type { AvatarDto, ProfileDto, ProfilePlayDto } from '../../../shared/api.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Coins } from '../../components/Coin.tsx'
import { LinkRow, Rows } from '../../components/Rows.tsx'
import { Sheet } from '../../components/Sheet.tsx'
import { formatMonth, formatShortDay } from '../../lib/format.ts'
import { precisionText, scoreText, wordsOf } from '../play/games/words.ts'
import { Medals } from './Medals.tsx'
import styles from './ProfilePage.module.css'

const PODIUM = ['🥇', '🥈', '🥉']

/** Di un gioco che non c'è più resta la precisione: il suo punteggio non direbbe niente. */
const scoreOf = ({ game, score, accuracy, forfeit }: ProfilePlayDto) =>
  wordsOf(game.id) ? scoreText(game.id, score, forfeit) : precisionText(accuracy, forfeit)

type CardProps = {
  avatar: AvatarDto
  name: string
  detail: string
  /** Dove si cambiano nome e personaggio: solo nel proprio. */ edit?: string
}

/** In cima al profilo, sul giallo del biglietto: chi è. */
export const ProfileCard = ({ avatar, name, detail, edit }: CardProps) => (
  <header className={styles.hero}>
    {edit ? (
      // La matita porta già lì: chi usa lo screen reader non la incontra due volte.
      <Link to={edit} className={styles.face} tabIndex={-1} aria-hidden="true" viewTransition>
        <Avatar avatar={avatar} size={84} />
      </Link>
    ) : (
      <Avatar avatar={avatar} size={84} />
    )}
    <div className={styles.who}>
      <h1>{name}</h1>
      <p>{detail}</p>
    </div>
    {edit && (
      <Link to={edit} className={styles.edit} aria-label="Cambia nome e personaggio" viewTransition>
        <Pencil size={22} strokeWidth={2.4} />
      </Link>
    )}
  </header>
)

function Stats({ profile }: { profile: ProfileDto }) {
  const stats = [
    { label: profile.played === 1 ? 'Partita' : 'Partite', value: profile.played },
    { label: profile.wins === 1 ? 'Vittoria' : 'Vittorie', value: profile.wins },
    { label: profile.perfect === 1 ? 'Perfetta' : 'Perfette', value: profile.perfect },
  ]
  return (
    <dl className={styles.stats}>
      {stats.map(({ label, value }) => (
        <div key={label} className={styles.stat}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

const Records = ({ profile }: { profile: ProfileDto }) => (
  <ul>
    {profile.games.map(({ game, plays, bestScore, bestAccuracy }) => (
      <li key={game.id} className={styles.record}>
        <span>
          <span className={styles.name}>{game.name}</span>
          <span className={styles.detail}>
            {scoreText(game.id, bestScore)} · {plays === 1 ? '1 partita' : `${plays} partite`}
          </span>
        </span>
        <span className={styles.best}>{bestAccuracy}%</span>
      </li>
    ))}
  </ul>
)

const Podiums = ({ profile }: { profile: ProfileDto }) => (
  <ul>
    {profile.podiums.map((p) => (
      <li key={`${p.groupId}-${p.season}`} className={styles.row}>
        <span className={styles.podium} role="img" aria-label={`${p.position}° posto`}>
          {PODIUM[p.position - 1]}
        </span>
        <span>
          <span className={styles.name}>{p.groupName}</span>
          <span className={styles.detail}>{formatMonth(p.season)}</span>
        </span>
        <Coins value={p.points} />
      </li>
    ))}
  </ul>
)

const LastPlays = ({ profile }: { profile: ProfileDto }) => (
  <ul>
    {profile.history.map((play) => (
      <li key={`${play.groupId}-${play.date}`} className={styles.row}>
        <span className={styles.date}>{formatShortDay(play.date)}</span>
        <span>
          <span className={styles.name}>{play.game.name}</span>
          <span className={styles.detail}>
            {play.groupName} · {scoreOf(play)} · {play.decided ? `${play.position}°\u00a0su\u00a0${play.players}` : 'in corso'}
          </span>
        </span>
        <Coins value={play.points} plus />
      </li>
    ))}
  </ul>
)

const SHEETS = {
  record: { title: 'Record personali', Content: Records },
  podi: { title: 'Podi di fine stagione', Content: Podiums },
  partite: { title: 'Ultime partite', Content: LastPlays },
}

function podiumText({ podiums, seasonWins }: ProfileDto) {
  const count = podiums.length === 1 ? '1 podio' : `${podiums.length} podi`
  return seasonWins === 0 ? count : `${count}, ${seasonWins === 1 ? '1 stagione vinta' : `${seasonWins} stagioni vinte`}`
}

type BodyProps = {
  profile: ProfileDto
  /** Come va la stagione: sta fra i numeri e le medaglie. */
  season: ReactNode
  /** Cosa dire a chi non ha ancora giocato. */
  empty: string
  mine?: boolean
}

/** Numeri, stagione, medaglie e, dietro le ultime righe, record, podi e partite: uguali nel proprio profilo e in quello di un amico. */
export function ProfileBody({ profile, season, empty, mine = false }: BodyProps) {
  const [open, setOpen] = useState<keyof typeof SHEETS | null>(null)
  const sheet = open && SHEETS[open]
  return (
    <>
      <Stats profile={profile} />
      {season}
      <Medals profile={profile} />
      {profile.history.length === 0 ? (
        <p className={styles.empty}>{empty}</p>
      ) : (
        <Rows plain>
          {profile.games.length > 0 && (
            <LinkRow
              icon={Trophy}
              label="Record personali"
              detail={`I ${mine ? 'tuoi' : 'suoi'} migliori risultati`}
              onClick={() => setOpen('record')}
            />
          )}
          {profile.podiums.length > 0 && (
            <LinkRow icon={Award} label="Podi di fine stagione" detail={podiumText(profile)} onClick={() => setOpen('podi')} />
          )}
          <LinkRow
            icon={History}
            label="Ultime partite"
            detail={mine ? 'Una per una, in tutti i gruppi' : 'Una per una, nei gruppi in comune'}
            onClick={() => setOpen('partite')}
          />
        </Rows>
      )}
      {sheet && (
        <Sheet title={sheet.title} onClose={() => setOpen(null)}>
          <sheet.Content profile={profile} />
        </Sheet>
      )}
    </>
  )
}
