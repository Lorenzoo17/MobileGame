import type { ReactNode } from 'react'
import type { GameId, GameInfo } from '../../../shared/games.ts'
import { Button } from '../../components/Button.tsx'
import { BackBar, Page } from '../../components/Page.tsx'
import { FerryGuide } from './ferry/FerryGuide.tsx'
import styles from './GameIntro.module.css'

/** Schema con legenda, solo per i giochi che ne hanno bisogno. */
const GUIDES: Partial<Record<GameId, () => ReactNode>> = { traghetto: FerryGuide }

type Props = {
  game: GameInfo
  backTo: string
  /** Cosa c'è in palio: un solo invio, oppure prova libera. */
  stakes: string
  startLabel: string
  onStart: () => void
}

/** Le regole, prima di ogni partita. Il gioco parte solo quando si tocca il pulsante: vale anche per quelli a tempo. */
export function GameIntro({ game, backTo, stakes, startLabel, onStart }: Props) {
  const Guide = GUIDES[game.id]
  const start = () => {
    // L'indirizzo non cambia, quindi qui lo scorrimento va riportato in cima a mano.
    window.scrollTo(0, 0)
    onStart()
  }

  return (
    <Page>
      <BackBar to={backTo} label="Torna al gruppo" title={game.name} />
      <h1 className={styles.title}>Come si gioca</h1>
      <ol className={styles.rules}>
        {game.rules.map((rule) => (
          <li key={rule}>{rule}</li>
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
