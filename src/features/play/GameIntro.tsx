import { Ticket, Trophy } from 'lucide-react'
import type { ComponentType, ReactNode } from 'react'
import { RETIRED_GAMES, type GameInfo } from '../../../shared/games.ts'
import { Button, ButtonLink } from '../../components/Button.tsx'
import cards from '../../components/Card.module.css'
import { FormError } from '../../components/FormError.tsx'
import { BackBar, Page } from '../../components/Page.tsx'
import { DayTicket } from './DayTicket.tsx'
import styles from './GameIntro.module.css'

/** I tentativi della giornata, uno per biglietto: quelli usati sono strappati via. */
function Stubs({ left, max }: { left: number; max: number }) {
  return (
    <span className={styles.stubs} aria-hidden="true">
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={i < left ? styles.stub : `${styles.stub} ${styles.gone}`}>
          <Ticket size={30} strokeWidth={2.2} />
        </span>
      ))}
    </span>
  )
}

/** Il testo con le parole chiave, fra **asterischi**, in risalto. */
const marked = (text: string) => text.split('**').map((part, i) => (i % 2 ? <b key={i}>{part}</b> : part))

type Props = {
  game: GameInfo
  backTo: string
  backLabel?: string
  /** Che partita è, in cima al biglietto: "Sfida di oggi", "Prova". */
  eyebrow: string
  /** Il numero del biglietto. */
  corner?: string
  /** La cosa da sapere prima di cominciare: "Ti restano 2 tentativi". */
  headline: string
  /** I tentativi, disegnati accanto. */
  attempts?: { left: number; max: number }
  /** Cosa c'è in palio, sotto il titolo. */
  stakes: ReactNode
  startLabel: string
  onStart: () => void
  pending?: boolean
  error?: string
  /** Lo schemino sotto le regole, se il gioco ne ha uno. */
  Guide?: ComponentType
}

/** Prima di ogni partita: quanti tentativi restano e le regole. Il gioco parte solo quando si tocca il pulsante. */
export function GameIntro({
  game,
  backTo,
  backLabel = 'Torna al gruppo',
  eyebrow,
  corner,
  headline,
  attempts,
  stakes,
  startLabel,
  onStart,
  pending = false,
  error,
  Guide,
}: Props) {
  const start = () => {
    // L'indirizzo non cambia, quindi qui lo scorrimento va riportato in cima a mano.
    window.scrollTo(0, 0)
    onStart()
  }

  return (
    <Page>
      <BackBar to={backTo} label={backLabel} title={game.name} />
      <DayTicket
        eyebrow={eyebrow}
        corner={corner}
        title={headline}
        top={
          <div className={styles.headline}>
            <div>
              <h1>{headline}</h1>
              <div className={styles.stakes}>{stakes}</div>
            </div>
            {attempts && <Stubs {...attempts} />}
          </div>
        }
      >
        <h2 className={styles.how}>Come si gioca</h2>
        <div className={styles.rules}>
          {game.rules.map((rule) => (
            <p key={rule}>{marked(rule)}</p>
          ))}
          <p className={styles.points}>
            <Trophy size={22} strokeWidth={2.4} aria-hidden="true" />
            <span>{marked(game.points)}</span>
          </p>
        </div>
      </DayTicket>
      {Guide && (
        <div className={styles.guide}>
          <Guide />
        </div>
      )}
      <div className={styles.start}>
        <FormError message={error} />
        <Button onClick={start} disabled={pending}>
          {startLabel}
        </Button>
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
      <section className={cards.section}>
        <h1>{retired ?? 'Gioco nuovo'}</h1>
        <p>
          {retired
            ? 'Questo gioco non c’è più. I gettoni di quella giornata restano in classifica.'
            : 'Per giocare la sfida di oggi serve la versione più recente dell’app. Ricarica la pagina.'}
        </p>
        <ButtonLink to={backTo}>Torna al gruppo</ButtonLink>
      </section>
    </Page>
  )
}
