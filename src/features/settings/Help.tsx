import { useSupport } from '../../api/hooks.ts'
import { useLocation } from 'react-router'
import { ButtonLink } from '../../components/Button.tsx'
import { Sheet } from '../../components/Sheet.tsx'
import styles from './Help.module.css'

const QUESTIONS = [
  {
    q: 'Come si prendono i gettoni?',
    a: 'La precisione della partita diventa gettoni: 90% sono 90. Ogni amico che batti aggiunge il 10%, e più il mese va avanti più valgono. Con i gettoni si sale in classifica.',
  },
  {
    q: 'Quante volte si può giocare?',
    a: 'Due volte al giorno in ogni gruppo: vale il risultato migliore. In più c’è una prova sola, senza gettoni.',
  },
  { q: 'Quando si chiude la sfida?', a: 'A mezzanotte, oppure prima se avete finito tutti i tentativi.' },
  {
    q: 'Non mi arrivano le notifiche',
    a: 'Accendi «Avvisi di sfida» su ogni telefono che usi, e controlla che il browser non le blocchi. Su iPhone l’app va prima aggiunta alla schermata Home.',
  },
  { q: 'Cos’è la settimana del boss?', a: 'Gli ultimi 7 giorni del mese. Presto ci sarà un nemico da battere tutti insieme.' },
]

/** Come si gioca, in poche domande. */
export function Help({ onClose }: { onClose: () => void }) {
  const { pathname } = useLocation()
  const { data: support } = useSupport()
  return (
    <Sheet title="Come si gioca" onClose={onClose}>
      <div className={styles.list}>
        {QUESTIONS.map(({ q, a }) => (
          <details key={q} className={styles.item}>
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
      {support?.email && (
        <ButtonLink to={`mailto:${support.email}`} variant="secondary" reloadDocument>
          Scrivici
        </ButtonLink>
      )}
      <ButtonLink to="/benvenuto" state={{ back: pathname }} variant="secondary" viewTransition>
        Rivedi come funziona
      </ButtonLink>
    </Sheet>
  )
}
