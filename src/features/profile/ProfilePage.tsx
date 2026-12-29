import { Settings } from 'lucide-react'
import { useLocation } from 'react-router'
import { useProfile } from '../../api/hooks.ts'
import { BackBar, CornerLink, LoadError, Loading, Page } from '../../components/Page.tsx'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useMaybeOpenGroup } from '../groups/GroupLayout.tsx'
import { backFrom } from './PlayerLink.tsx'
import { ProfileBody, ProfileCard } from './ProfileParts.tsx'
import { MySeasons, SeasonRow } from './SeasonRow.tsx'

/**
 * Il profilo di chi usa l'app. I numeri vengono da tutti i suoi gruppi; aperto dentro un gruppo ne prende il colore,
 * il nome che si ha lì e la sua stagione.
 */
export function ProfilePage() {
  const me = useCurrentUser()
  const group = useMaybeOpenGroup()
  const { pathname, state } = useLocation()
  const { data: profile, error, refetch } = useProfile()
  const base = group ? `/gruppi/${group.id}` : ''
  const name = (group ? group.members.find((m) => m.id === me.id)?.name : me.lastName) ?? 'Ciao!'
  const days = profile?.streakNow ?? 0

  return (
    <Page>
      <BackBar
        to={backFrom(state, base || '/') ?? (base || '/')}
        label="Torna indietro"
        title="Profilo"
        corner={
          <CornerLink to={`${base}/impostazioni`} state={{ back: pathname }} aria-label="Impostazioni">
            <Settings size={24} strokeWidth={2.4} />
          </CornerLink>
        }
      />
      <ProfileCard
        avatar={me.avatar}
        name={name}
        detail={days > 1 ? `Il tuo profilo · ${days} giorni di fila` : 'Il tuo profilo'}
        edit={`${base}/personaggio`}
      />
      {profile ? (
        <ProfileBody
          profile={profile}
          season={group ? <SeasonRow group={group} playerId={me.id} title="La mia stagione" /> : <MySeasons />}
          empty="Qui compariranno i tuoi record e le tue partite."
          mine
        />
      ) : error ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : (
        <Loading />
      )}
    </Page>
  )
}
