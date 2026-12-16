import { FlaskConical, Settings } from 'lucide-react'
import { Link } from 'react-router'
import type { GroupSummaryDto } from '../../../shared/api.ts'
import { useGroups } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { ButtonLink } from '../../components/Button.tsx'
import { BottomActions, LoadError, Loading, Page } from '../../components/Page.tsx'
import { useCurrentUser } from '../auth/currentUser.ts'
import styles from './HomePage.module.css'
import { Lights } from './Lights.tsx'
import { Stall } from './Stall.tsx'

/** Da soli non c'è sfida: prima serve invitare qualcuno. */
const isMyTurn = ({ members, myTurn }: GroupSummaryDto) => myTurn && members.length > 1

function statusOf({ members, playedToday }: GroupSummaryDto): string {
  if (members.length === 1) return 'Invita qualcuno'
  return playedToday === members.length ? 'Avete giocato tutti' : `Oggi: ${playedToday} su ${members.length}`
}

/** Prima i gruppi che aspettano chi guarda; per il resto l'ordine non cambia. */
const byTurn = (groups: GroupSummaryDto[]) => groups.toSorted((a, b) => Number(isMyTurn(b)) - Number(isMyTurn(a)))

const NoGroups = () => (
  <div className={styles.empty}>
    <Stall
      name="Il tuo primo gruppo"
      players={[
        { id: 'a', name: '', avatar: { shape: 'trifoglio', color: 'lime' } },
        { id: 'b', name: '', avatar: { shape: 'goccia', color: 'rosa' } },
      ]}
    >
      Ti aspetta
    </Stall>
    <p>Crea un gruppo e invita gli amici, oppure entra con il codice che ti hanno mandato.</p>
  </div>
)

export function HomePage() {
  const me = useCurrentUser()
  const { data: groups, error, refetch } = useGroups()

  return (
    <Page>
      <header className={styles.header}>
        <h1>I tuoi gruppi</h1>
        <nav className={styles.tools}>
          <Link to="/profilo" className={styles.profile} aria-label="Il tuo profilo">
            <Avatar avatar={me.avatar} size={40} />
          </Link>
          <Link to="/impostazioni" className={styles.settings} aria-label="Impostazioni">
            <Settings size={28} strokeWidth={2.5} />
          </Link>
        </nav>
      </header>
      <Lights />

      {groups?.length === 0 && <NoGroups />}
      {groups && groups.length > 0 && (
        <ul className={styles.list}>
          {byTurn(groups).map((group) => (
            <li key={group.id}>
              <Link to={`/gruppi/${group.id}`} className={styles.stall} viewTransition>
                <Stall name={group.name} players={group.members} group={group}>
                  {isMyTurn(group) ? <span className={styles.turn}>Tocca a te</span> : statusOf(group)}
                </Stall>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!groups && (error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />)}

      {/* Solo per lo sviluppo: da togliere insieme alla sala prove. */}
      <Link to="/sala-prove" className={styles.lab}>
        <FlaskConical size={20} strokeWidth={2.5} aria-hidden="true" />
        Sala prove dei giochi (sviluppo)
      </Link>

      <BottomActions>
        <ButtonLink to="/gruppi/nuovo">Crea un gruppo</ButtonLink>
        <ButtonLink to="/invito" variant="secondary">
          Ho un codice
        </ButtonLink>
      </BottomActions>
    </Page>
  )
}
