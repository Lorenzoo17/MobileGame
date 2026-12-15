import { Navigate, useLocation, useParams } from 'react-router'
import { useFriendProfile } from '../../api/hooks.ts'
import { Avatar } from '../../components/Avatar.tsx'
import { BackBar, LoadError, Loading, Page } from '../../components/Page.tsx'
import { useCurrentUser } from '../auth/currentUser.ts'
import { useOpenGroup } from '../groups/GroupLayout.tsx'
import { backFrom } from './PlayerLink.tsx'
import { ProfileSections } from './ProfilePage.tsx'
import styles from './ProfilePage.module.css'

/** Il profilo di un amico, aperto dalla lista del gruppo: solo partite e podi dei gruppi in comune. */
export function FriendProfilePage() {
  const me = useCurrentUser()
  const group = useOpenGroup()
  const { userId = '' } = useParams()
  const { data: profile, error, refetch } = useFriendProfile(group.id, userId)
  // Si torna da dove si è toccato il personaggio (Oggi, classifica…); di base alla lista degli amici.
  const back = backFrom(useLocation().state, `/gruppi/${group.id}`) ?? `/gruppi/${group.id}/amici`

  if (userId === me.id) return <Navigate to="/profilo" replace state={{ back }} />

  return (
    <Page>
      <BackBar to={back} label="Torna indietro" />
      {profile ? (
        <>
          <header className={styles.hero}>
            <Avatar avatar={profile.player.avatar} size={120} />
            <h1>{profile.player.name}</h1>
            <p className={styles.detail}>
              {profile.sharedGroups === 1
                ? `Le partite giocate in ${group.name}.`
                : `Le partite dei ${profile.sharedGroups} gruppi che avete in comune.`}
            </p>
          </header>
          <ProfileSections profile={profile} empty={`${profile.player.name} non ha ancora giocato qui.`} />
        </>
      ) : error ? (
        <LoadError error={error} onRetry={() => void refetch()} />
      ) : (
        <Loading />
      )}
    </Page>
  )
}
