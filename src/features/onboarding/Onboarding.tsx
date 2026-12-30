import { CalendarDays, Gamepad2, Swords } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BEAT_COINS, MULTIPLIERS, PLAY_COINS } from '../../../shared/season.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { Button } from '../../components/Button.tsx'
import { formatNumber } from '../../lib/format.ts'
import { Stall } from '../groups/Stall.tsx'
import styles from './Onboarding.module.css'

type Step = { title: string; text: string; picture: ReactNode }

const WEEKS = ['1ª settimana', '2ª settimana', '3ª settimana', 'Boss']

const STEPS: Step[] = [
  {
    title: 'Benvenuto alla fiera!',
    text: 'Ogni gruppo di amici è un bancone. Creane uno o entra con un invito: si gioca solo tra amici.',
    picture: (
      <div className={styles.stall}>
        <Stall
          name="Il vostro bancone"
          players={[
            { id: 'a', name: '', avatar: { shape: 'fantasma', color: 'menta' } },
            { id: 'b', name: '', avatar: { shape: 'fiore', color: 'corallo' } },
            { id: 'c', name: '', avatar: { shape: 'quadro', color: 'cielo' } },
            { id: 'd', name: '', avatar: { shape: 'tondo', color: 'sole' } },
          ]}
          group={{ color: 'petrolio' }}
          status={<span className={styles.turn}>Tocca a te</span>}
        />
      </div>
    ),
  },
  {
    title: 'Una sfida al giorno',
    text: 'Ogni giorno c’è un minigioco nuovo, uguale per tutto il gruppo. Hai due tentativi fino a mezzanotte e vale il migliore. Prima puoi fare una prova.',
    picture: (
      <div className={styles.badges}>
        <span className={styles.badge}>
          <CalendarDays size={56} strokeWidth={2.25} />
        </span>
        <span className={`${styles.badge} ${styles.big}`}>
          <Gamepad2 size={84} strokeWidth={2.25} />
        </span>
      </div>
    ),
  },
  {
    title: 'Gioca bene, batti gli amici',
    text: `Ogni partita vale ${PLAY_COINS} gettoni, e ogni amico che batti altri ${BEAT_COINS}. Più il mese va avanti, più si moltiplicano.`,
    picture: (
      <ol className={styles.weeks}>
        {MULTIPLIERS.map((m, i) => (
          <li key={WEEKS[i]} className={styles.week} style={{ height: `${46 + i * 18}%` }}>
            <span className={styles.times}>×{formatNumber(m)}</span>
            <span className={styles.weekName}>{WEEKS[i]}</span>
          </li>
        ))}
      </ol>
    ),
  },
  {
    title: 'Una stagione al mese',
    text: 'La classifica riparte ogni mese e il podio resta nel tuo profilo. Presto, negli ultimi 7 giorni, arriverà il boss da battere tutti insieme.',
    picture: (
      <div className={styles.podium}>
        {[
          { place: 2, avatar: { shape: 'fiore', color: 'corallo' } as const },
          { place: 1, avatar: { shape: 'goccia', color: 'rosa' } as const },
          { place: 3, avatar: { shape: 'trifoglio', color: 'lime' } as const },
        ].map(({ place, avatar }) => (
          <div key={place} className={styles.step}>
            <Avatar avatar={avatar} size={place === 1 ? 84 : 68} />
            <span className={styles.block} data-place={place}>
              {place}
            </span>
          </div>
        ))}
        <span className={styles.boss}>
          <Swords size={30} strokeWidth={2.5} />
        </span>
      </div>
    ),
  },
]

/**
 * Le schermate di benvenuto: cosa sono bancone, sfida del giorno, gettoni e stagione.
 * Si vedono al primo accesso e si possono rivedere dalle impostazioni.
 */
export function Onboarding({ onDone }: { onDone: () => void }) {
  const [index, setIndex] = useState(0)
  const title = useRef<HTMLHeadingElement>(null)
  const step = STEPS[index]!
  const last = index === STEPS.length - 1

  // Chi usa lo screen reader sente subito la schermata nuova.
  const moved = useRef(false)
  useEffect(() => {
    if (moved.current) title.current?.focus()
    moved.current = true
  }, [index])

  return (
    <main className={styles.page}>
      <header className={styles.top}>
        <p className={styles.count}>
          {index + 1} di {STEPS.length}
        </p>
        {!last && (
          <Button variant="quiet" onClick={onDone}>
            Salta
          </Button>
        )}
      </header>

      <div key={index} className={styles.slide}>
        <div className={styles.picture} aria-hidden="true">
          {step.picture}
        </div>
        <h1 ref={title} tabIndex={-1} className={styles.title}>
          {step.title}
        </h1>
        <p className={styles.text}>{step.text}</p>
      </div>

      <div className={styles.dots} aria-hidden="true">
        {STEPS.map((s, i) => (
          <span key={s.title} className={i === index ? `${styles.dot} ${styles.current}` : styles.dot} />
        ))}
      </div>

      <div className={styles.actions}>
        <Button onClick={() => (last ? onDone() : setIndex(index + 1))}>{last ? 'Si comincia!' : 'Avanti'}</Button>
        {index > 0 && (
          <Button variant="quiet" onClick={() => setIndex(index - 1)}>
            Indietro
          </Button>
        )}
      </div>
    </main>
  )
}
