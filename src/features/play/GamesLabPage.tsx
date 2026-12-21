import { FlaskConical } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { GAME_IDS, GAMES } from '../../../shared/games.ts'
import { GameMusic } from '../../audio/GameMusic.tsx'
import { BackBar, Page } from '../../components/Page.tsx'
import { AVATAR_FILL } from '../../styles/theme.ts'
import { useCurrentUser } from '../auth/currentUser.ts'
import { clientGame } from './games/registry.ts'
import { GameIntro, UnknownGame } from './GameIntro.tsx'
import styles from './GamesLabPage.module.css'

/*
 * Sala prove: SOLO PER LO SVILUPPO, da togliere quando i giochi sono pronti
 * (questo file, il suo .module.css, le due rotte in App.tsx e il link in fondo a HomePage).
 * Ogni gioco si prova con tutti i livelli, sul telefono: niente server, niente punti.
 */

const HOME = '/sala-prove'

/** La lista dei giochi fatti finora: si sceglie, si leggono le regole, si gioca e si torna qui. */
export function GamesLabPage() {
  // Il più nuovo in cima.
  const ready = [...GAME_IDS].reverse().filter((id) => clientGame(id))
  return (
    <Page>
      <BackBar to="/" label="Torna ai gruppi" />
      <h1 className={styles.title}>Sala prove</h1>
      <p className={styles.note}>
        <FlaskConical size={20} strokeWidth={2.5} aria-hidden="true" />
        Solo per lo sviluppo: qui provi ogni gioco con tutti i livelli. Non dà punti e non va in classifica.
      </p>
      <ul className={styles.list}>
        {ready.map((id) => (
          <li key={id}>
            <Link to={`${HOME}/${id}`} className={styles.game}>
              <span className={styles.name}>{GAMES[id].name}</span>
              <span>{GAMES[id].tagline}</span>
              <span className={styles.duration}>{GAMES[id].duration}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  )
}

/** Un gioco della sala prove: prima le regole, poi la partita completa. */
export function GamesLabGamePage() {
  const { gameId = '' } = useParams()
  const me = useCurrentUser()
  const [playing, setPlaying] = useState(false)
  const game = clientGame(gameId)
  const info = Object.hasOwn(GAMES, gameId) ? GAMES[gameId as keyof typeof GAMES] : null
  if (!game || !info) return <UnknownGame backTo={HOME} />

  if (!playing) {
    return (
      <GameIntro
        game={info}
        backTo={HOME}
        backLabel="Torna ai giochi"
        stakes="Prova libera: non dà punti."
        startLabel="Gioca"
        onStart={() => setPlaying(true)}
      />
    )
  }

  return (
    <Page fill>
      <BackBar to={HOME} label="Torna ai giochi" title={info.name} sound />
      <GameMusic game={gameId} />
      <game.Practice color={AVATAR_FILL[me.avatar.color]} home={HOME} homeLabel="Torna ai giochi" full />
    </Page>
  )
}
