import { Outlet, useOutletContext, useParams } from 'react-router'
import type { GroupDto } from '../../../shared/api.ts'
import { useGroup, useGroupSync, useKnownGroup } from '../../api/hooks.ts'
import { BackBar, LoadError, Loading, Page } from '../../components/Page.tsx'
import { useGroupTheme } from '../../styles/theme.ts'
import { GroupHeader } from './GroupHeader.tsx'

/** Il gruppo aperto, per tutte le pagine dentro GroupLayout. */
export const useOpenGroup = () => useOutletContext<GroupDto>()
/** Come useOpenGroup, per i componenti che si usano anche fuori da un gruppo (i giochi di prova). */
export const useMaybeOpenGroup = () => useOutletContext<GroupDto | undefined>()

/** Carica il gruppo, ne applica il colore e lo passa alle pagine interne. */
export function GroupLayout() {
  const { groupId = '' } = useParams()
  const { data: group, error, refetch } = useGroup(groupId)
  const known = useKnownGroup(groupId)
  useGroupTheme((group ?? known)?.color, groupId)
  useGroupSync(groupId)

  if (group) return <Outlet context={group} />
  if (known && !error) {
    return (
      <>
        <GroupHeader group={known} />
        <Loading />
      </>
    )
  }
  return (
    <Page>
      <BackBar to="/" label="Torna ai gruppi" />
      {error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />}
    </Page>
  )
}
