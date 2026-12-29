import { Navigate, useLocation, useParams } from 'react-router'
import { useFriendProfile } from '../../api/hooks.ts'
import { BackBar, LoadError, Loading, Page } from '../../components/Page.tsx'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { backFrom } from './PlayerLink.tsx'
import { ProfileBody, ProfileCard } from './ProfileParts.tsx'
import { SeasonRow } from './SeasonRow.tsx'

/** Il profilo di un amico, aperto dalla lista del gruppo: solo partite e podi dei gruppi in comune. */
export function FriendProfilePage() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const { userId = '' } = useParams()
  const { data: profile, error, refetch } = useFriendProfile(group.id, userId)
  const base = `/gruppi/${group.id}`
  // Si torna da dove si è toccato il personaggio (Oggi, classifica…); di base alla lista degli amici.
  const back = backFrom(useLocation().state, base) ?? `${base}/amici`

  if (userId === me.id) return <Navigate to={`${base}/profilo`} replace state={{ back }} />

  return (
    <Page>
      <BackBar to={back} label="Torna indietro" title="Profilo" />
      {profile ? (
        <>
          <ProfileCard
            avatar={profile.player.avatar}
            name={profile.player.name}
            detail={profile.sharedGroups === 1 ? `Le partite in ${group.name}` : `Le partite dei ${profile.sharedGroups} gruppi in comune`}
          />
          <ProfileBody
            profile={profile}
            season={<SeasonRow group={group} playerId={profile.player.id} title="Questa stagione" />}
            empty={`${profile.player.name} non ha ancora giocato qui.`}
          />
        </>
      ) : error ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : (
        <Loading />
      )}
    </Page>
  )
}
