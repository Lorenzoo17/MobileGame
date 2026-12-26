import type { ComponentType } from 'react'
import { RETIRED_GAMES, type GameInfo } from '../../../shared/games.ts'
import { Button, ButtonLink } from '../../components/Button.tsx'
import { BackBar, Page } from '../../components/Page.tsx'
import styles from './GameIntro.module.css'

type Props = {
  game: GameInfo
  backTo: string
  backLabel?: string
  /** Cosa c'è in palio: un solo invio, oppure prova libera. */
  stakes: string
  startLabel: string
  onStart: () => void
  /** Lo schemino sotto le regole, se il gioco ne ha uno. */
  Guide?: ComponentType
}

/** Le regole, prima di ogni partita. Il gioco parte solo quando si tocca il pulsante: vale anche per quelli a tempo. */
export function GameIntro({ game, backTo, backLabel = 'Torna al gruppo', stakes, startLabel, onStart, Guide }: Props) {
  const start = () => {
    // L'indirizzo non cambia, quindi qui lo scorrimento va riportato in cima a mano.
    window.scrollTo(0, 0)
    onStart()
  }

  return (
    <Page>
      <BackBar to={backTo} label={backLabel} title={game.name} />
      <h1 className={styles.title}>Come si gioca</h1>
      <ol className={styles.rules}>
        {game.rules.map((rule) => (
          <li key={rule}>
            <span>{rule.split('**').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))}</span>
          </li>
        ))}
      </ol>
      {Guide && <Guide />}
      <div className={styles.start}>
        <p>{stakes}</p>
        <Button onClick={start}>{startLabel}</Button>
      </div>
    </Page>
  )
}

/** Un gioco tolto dal catalogo, o uno che questa versione dell'app non conosce ancora. */
export function UnknownGame({ backTo, id = '' }: { backTo: string; id?: string }) {
  const retired = RETIRED_GAMES[id]
  return (
    <Page>
      <BackBar to={backTo} label="Torna al gruppo" />
      <h1 className={styles.title}>{retired ?? 'Gioco nuovo'}</h1>
      <p>
        {retired
          ? 'Questo gioco non c’è più. I punti di quella giornata restano in classifica.'
          : 'Per giocare la sfida di oggi serve la versione più recente dell’app. Ricarica la pagina.'}
      </p>
      <ButtonLink to={backTo}>Torna al gruppo</ButtonLink>
    </Page>
  )
}
