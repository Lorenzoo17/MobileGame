import { Settings } from 'lucide-react'
import type { CSSProperties } from 'react'
import { Link } from 'react-router'
import type { GroupSummaryDto } from '../../../shared/api.ts'
import { useGroups } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { AvatarPile } from '../../components/AvatarPile.tsx'
import { ButtonLink } from '../../components/Button.tsx'
import { Motif } from '../../components/Motif.tsx'
import { BottomActions, LoadError, Loading, Page } from '../../components/Page.tsx'
import { GROUP_TINT } from '../../styles/theme.ts'
import styles from './HomePage.module.css'

function TodayStatus({ members, playedToday, myTurn }: GroupSummaryDto) {
  if (members.length === 1) return <span>Invita qualcuno</span>
  if (myTurn) return <span className={styles.turn}>Tocca a te</span>
  return <span>{playedToday === members.length ? 'Avete giocato tutti' : `Oggi: ${playedToday} su ${members.length}`}</span>
}

const GroupCard = ({ group }: { group: GroupSummaryDto }) => (
  <li>
    <Link
      to={`/gruppi/${group.id}`}
      className={styles.card}
      style={{ '--card': GROUP_TINT[group.color] } as CSSProperties}
    >
      <Motif color={group.color} />
      <h2 className={styles.name}>{group.name}</h2>
      <div className={styles.row}>
        <AvatarPile players={group.members} size={32} />
        <TodayStatus {...group} />
      </div>
    </Link>
  </li>
)

const NoGroups = () => (
  <div className={styles.empty}>
    <div className={styles.duo} aria-hidden="true">
      <Avatar avatar={{ shape: 'trifoglio', color: 'lime' }} size={96} />
      <Avatar avatar={{ shape: 'goccia', color: 'rosa' }} size={96} />
    </div>
    <h2>Qui manca la compagnia</h2>
    <p>Crea un gruppo e invita gli amici, oppure entra con il codice che ti hanno mandato.</p>
  </div>
)

export function HomePage() {
  const { data: groups, error, refetch } = useGroups()

  return (
    <Page>
      <header className={styles.header}>
        <h1>I tuoi gruppi</h1>
        <Link to="/impostazioni" className={styles.settings} aria-label="Impostazioni">
          <Settings size={28} strokeWidth={2.5} />
        </Link>
      </header>

      {groups?.length === 0 && <NoGroups />}
      {groups && groups.length > 0 && (
        <ul className={styles.list}>
          {groups.map((group) => (
            <GroupCard key={group.id} group={group} />
          ))}
        </ul>
      )}
      {!groups && (error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />)}

      <BottomActions>
        <ButtonLink to="/gruppi/nuovo">Crea un gruppo</ButtonLink>
        <ButtonLink to="/invito" variant="secondary">
          Ho un codice
        </ButtonLink>
      </BottomActions>
    </Page>
  )
}
