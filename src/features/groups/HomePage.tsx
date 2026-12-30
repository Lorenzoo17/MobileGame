import { Check, FlaskConical, Plus, Settings, Ticket } from 'lucide-react'
import { Link } from 'react-router'
import type { GroupSummaryDto } from '../../../shared/api.ts'
import { useGroups } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { ButtonLink } from '../../components/Button.tsx'
import { Coins } from '../../components/Coin.tsx'
import { BottomActions, LoadError, Loading, Page } from '../../components/Page.tsx'
import { useCurrentUser } from '../auth/currentUser.ts'
import styles from './HomePage.module.css'
import { Stall } from './Stall.tsx'

/** Da soli non c'è sfida: prima serve invitare qualcuno. */
const isMyTurn = ({ members, myTurn }: GroupSummaryDto) => myTurn && members.length > 1

/** Prima i gruppi che aspettano chi guarda; per il resto l'ordine non cambia. */
const byTurn = (groups: GroupSummaryDto[]) => groups.toSorted((a, b) => Number(isMyTurn(b)) - Number(isMyTurn(a)))

function Status({ group }: { group: GroupSummaryDto }) {
  if (group.members.length === 1) return <span className={styles.pill}>Invita qualcuno</span>
  if (isMyTurn(group)) return <span className={styles.turn}>Tocca a te</span>
  return (
    <span className={styles.pill}>
      <Check size={18} strokeWidth={3} aria-hidden="true" />
      {group.playedToday === group.members.length ? 'Completata' : 'Già giocata'}
    </span>
  )
}

function subtitleOf(groups: GroupSummaryDto[]) {
  const turns = groups.filter(isMyTurn).length
  if (turns === 0) return 'Per oggi hai giocato ovunque'
  return turns === 1 ? 'Una sfida ti aspetta' : `${turns} sfide ti aspettano`
}

const NoGroups = () => (
  <div className={styles.empty}>
    <Stall
      name="Il tuo primo gruppo"
      players={[
        { id: 'a', name: '', avatar: { shape: 'trifoglio', color: 'lime' } },
        { id: 'b', name: '', avatar: { shape: 'goccia', color: 'rosa' } },
      ]}
      status={<span className={styles.pill}>Ti aspetta</span>}
    />
    <p>Crea un gruppo e invita gli amici, oppure entra con il codice che ti hanno mandato.</p>
  </div>
)

export function HomePage() {
  const me = useCurrentUser()
  const { data: groups, error, refetch } = useGroups()

  return (
    <Page>
      <header className={styles.header}>
        <Link to="/profilo" className={styles.round} aria-label="Il tuo profilo" viewTransition>
          <Avatar avatar={me.avatar} size={40} />
        </Link>
        <p className={styles.brand}>Tocca a te</p>
        <Link to="/impostazioni" className={styles.round} aria-label="Impostazioni" viewTransition>
          <Settings size={24} strokeWidth={2.4} />
        </Link>
      </header>
      <div>
        <h1>I tuoi gruppi</h1>
        {groups && groups.length > 0 && <p className={styles.sub}>{subtitleOf(groups)}</p>}
      </div>

      {groups?.length === 0 && <NoGroups />}
      {groups && groups.length > 0 && (
        <ul className={styles.list}>
          {byTurn(groups).map((group) => (
            <li key={group.id}>
              <Link to={`/gruppi/${group.id}`} className={styles.group} viewTransition>
                <Stall name={group.name} players={group.members} group={group} status={<Status group={group} />} lively={isMyTurn(group)}>
                  <span className={styles.game}>{group.gameName}</span>
                  <span className={styles.coins}>
                    <Coins value={group.points} size={18} />
                    {group.position && <span>· {group.position}° posto</span>}
                  </span>
                </Stall>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {!groups && (error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />)}

      <BottomActions>
        <ButtonLink to="/gruppi/nuovo">
          <Plus size={22} strokeWidth={2.75} aria-hidden="true" />
          Crea un gruppo
        </ButtonLink>
        <div className={styles.more}>
          <ButtonLink to="/invito" variant="quiet">
            <Ticket size={20} strokeWidth={2.5} aria-hidden="true" />
            Ho un codice
          </ButtonLink>
          {/* Solo per lo sviluppo: da togliere insieme alla sala prove. */}
          <ButtonLink to="/sala-prove" variant="quiet">
            <FlaskConical size={20} strokeWidth={2.5} aria-hidden="true" />
            Sala prove
          </ButtonLink>
        </div>
      </BottomActions>
    </Page>
  )
}
