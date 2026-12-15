import { useSupport } from '../../api/hooks.ts'
import { ButtonLink } from '../../components/Button.tsx'
import styles from './Help.module.css'

const QUESTIONS = [
  {
    q: 'Come si fanno punti?',
    a: 'Ogni giorno 10 punti per aver giocato e 10 per ogni amico che batti. Più avanti nel mese valgono di più: il bonus della settimana lo trovi in fondo a Oggi.',
  },
  { q: 'Quando si chiude la sfida?', a: 'A mezzanotte, oppure prima se hanno giocato tutti.' },
  {
    q: 'Non mi arrivano le notifiche',
    a: 'Attivale qui sopra su ogni telefono che usi, e controlla che il browser non le blocchi. Su iPhone l’app va prima aggiunta alla schermata Home.',
  },
  { q: 'Cos’è la settimana del boss?', a: 'Gli ultimi 7 giorni del mese. Presto ci sarà un nemico da battere tutti insieme.' },
]

export function Help() {
  const { data: support } = useSupport()
  return (
    <section className={styles.section} aria-labelledby="aiuto">
      <h2 id="aiuto">Aiuto</h2>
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
      <ButtonLink to="/benvenuto" variant="secondary" viewTransition>
        Rivedi come funziona
      </ButtonLink>
    </section>
  )
}
