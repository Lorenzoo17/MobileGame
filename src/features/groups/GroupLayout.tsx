import { Outlet, useOutletContext, useParams } from 'react-router'
import type { GroupDto } from '../../../shared/api.ts'
import { useGroup } from '../../api/hooks.ts'
import { BackBar, LoadError, Loading, Page } from '../../components/Page.tsx'
import { useGroupTheme } from '../../styles/theme.ts'

/** Il gruppo aperto, per tutte le pagine dentro GroupLayout. */
export const useOpenGroup = () => useOutletContext<GroupDto>()

/** Carica il gruppo, ne applica il colore e lo passa alle pagine interne. */
export function GroupLayout() {
  const { groupId = '' } = useParams()
  const { data: group, error, refetch } = useGroup(groupId)
  useGroupTheme(group?.color)

  if (group) return <Outlet context={group} />
  return (
    <Page>
      <BackBar to="/" label="Torna ai gruppi" />
      {error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />}
    </Page>
  )
}
