import { createContext, useContext, useEffect } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import type { MeDto } from '../../../shared/api.ts'
import { useMe } from '../../api/hooks.ts'
import { LoadError, Loading, Page } from '../../components/Page.tsx'
import { syncPush } from '../../lib/push.ts'

const CurrentUser = createContext<MeDto | null>(null)

/** Chi sta usando l'app. Disponibile in tutte le pagine dentro RequireUser. */
export function useCurrentUser(): MeDto {
  const user = useContext(CurrentUser)
  if (!user) throw new Error('useCurrentUser va usato dentro RequireUser')
  return user
}

/** Senza accesso si va al login, ricordando la pagina richiesta (per esempio un invito). */
export function RequireUser() {
  const { data: me, error, refetch } = useMe()
  const location = useLocation()
  const userId = me?.id

  useEffect(() => {
    if (userId) void syncPush().catch(() => undefined)
  }, [userId])

  if (me) {
    return (
      <CurrentUser value={me}>
        <Outlet />
      </CurrentUser>
    )
  }
  if (me === null) {
    // Dalle impostazioni si esce apposta: al rientro si riparte dai gruppi.
    const from = location.pathname === '/impostazioni' ? '/' : location.pathname
    return <Navigate to="/accedi" replace state={{ from }} />
  }
  return <Page>{error ? <LoadError error={error} onRetry={() => void refetch()} /> : <Loading />}</Page>
}
