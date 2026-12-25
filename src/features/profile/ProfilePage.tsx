import type { ProfileDto, ProfilePlayDto } from '../../../shared/api.ts'
import { useProfile } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { useLocation } from 'react-router'
import { BackBar, LoadError, Loading, Page } from '../../components/Page.tsx'
import { formatMonth } from '../../lib/format.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { clientGame, precisionText, scoreText } from '../play/games/registry.ts'
import { Medals } from './Medals.tsx'
import { backFrom } from './PlayerLink.tsx'
import styles from './ProfilePage.module.css'

const MEDALS = ['🥇', '🥈', '🥉']
const shortDay = new Intl.DateTimeFormat('it', { day: 'numeric', month: 'short', timeZone: 'UTC' })

/** Di un gioco che non c'è più resta la precisione: il suo punteggio non direbbe niente. */
const scoreOf = ({ game, score, accuracy, forfeit }: ProfilePlayDto) =>
  clientGame(game.id) ? scoreText(game.id, score, forfeit) : precisionText(accuracy, forfeit)

function Stats({ profile }: { profile: ProfileDto }) {
  const tiles = [
    { label: 'Partite', value: profile.played },
    { label: 'Giornate vinte', value: profile.wins },
    { label: 'Perfette', value: profile.perfect },
    { label: 'Stagioni vinte', value: profile.seasonWins },
  ]
  return (
    <dl className={styles.stats}>
      {tiles.map(({ label, value }) => (
        <div key={label} className={styles.stat}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

function Records({ profile }: { profile: ProfileDto }) {
  if (profile.games.length === 0) return null
  return (
    <section className={styles.section} aria-labelledby="record">
      <h2 id="record">Record</h2>
      <ul className={styles.cards}>
        {profile.games.map(({ game, plays, bestScore, bestAccuracy }) => (
          <li key={game.id} className={styles.card}>
            <p className={styles.cardTitle}>{game.name}</p>
            <p className={styles.big}>{scoreText(game.id, bestScore)}</p>
            <p className={styles.detail}>
              Precisione migliore {bestAccuracy}% · {plays === 1 ? '1 partita' : `${plays} partite`}
            </p>
          </li>
        ))}
      </ul>
    </section>
  )
}

function Podiums({ profile }: { profile: ProfileDto }) {
  if (profile.podiums.length === 0) return null
  return (
    <section className={styles.section} aria-labelledby="podi">
      <h2 id="podi">Podi</h2>
      <ul className={styles.rows}>
        {profile.podiums.map((p) => (
          <li key={`${p.groupId}-${p.season}`} className={styles.row}>
            <span className={styles.medal} aria-label={`${p.position}° posto`}>
              {MEDALS[p.position - 1]}
            </span>
            <span>
              <span className={styles.name}>{p.groupName}</span>
              <span className={styles.detail}>{formatMonth(p.season)}</span>
            </span>
            <span className={styles.points}>{p.points}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

function History({ profile, empty }: { profile: ProfileDto; empty: string }) {
  return (
    <section className={styles.section} aria-labelledby="storico">
      <h2 id="storico">Ultime partite</h2>
      {profile.history.length === 0 ? (
        <p className={styles.detail}>{empty}</p>
      ) : (
        <ul className={styles.rows}>
          {profile.history.map((play) => (
            <li key={`${play.groupId}-${play.date}`} className={styles.row}>
              <span className={styles.date}>{shortDay.format(Date.parse(play.date))}</span>
              <span>
                <span className={styles.name}>{play.groupName}</span>
                <span className={styles.detail}>
                  {scoreOf(play)} · {play.decided ? `${play.position}° su ${play.players}` : 'in corso'}
                </span>
              </span>
              <span className={styles.points}>+{play.points}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

/** Numeri, record, podi e ultime partite: uguali nel proprio profilo e in quello di un amico. */
export function ProfileSections({ profile, empty }: { profile: ProfileDto; empty: string }) {
  return (
    <>
      <Stats profile={profile} />
      <Medals profile={profile} />
      <Records profile={profile} />
      <Podiums profile={profile} />
      <History profile={profile} empty={empty} />
    </>
  )
}

/** Il profilo di chi usa l'app, da tutti i suoi gruppi. */
export function ProfilePage() {
  const me = useCurrentUser()
  const { data: profile, error, refetch } = useProfile()
  // Aperto toccando il proprio personaggio in un gruppo: la freccia riporta lì.
  const back = backFrom(useLocation().state, '/gruppi/')

  return (
    <Page>
      <BackBar to={back ?? '/'} label={back ? 'Torna indietro' : 'Torna ai gruppi'} />
      <header className={styles.hero}>
        <Avatar avatar={me.avatar} size={120} />
        <h1>Il tuo profilo</h1>
      </header>
      {profile ? (
        <ProfileSections profile={profile} empty="Qui compariranno le tue partite." />
      ) : error ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : (
        <Loading />
      )}
    </Page>
  )
}
