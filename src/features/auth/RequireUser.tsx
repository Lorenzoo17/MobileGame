import { useEffect, useState } from 'react'
import { Navigate, Outlet, useLocation } from 'react-router'
import { useFinishOnboarding, useMe } from '../../api/hooks.ts'
import { LoadError, Loading, Page } from '../../components/Page.tsx'
import { syncPush } from '../../lib/push.ts'
import { Onboarding } from '../onboarding/Onboarding.tsx'
import { CurrentUser } from './currentUser.ts'

/** Senza accesso si va al login, ricordando la pagina richiesta (per esempio un invito). */
export function RequireUser() {
  const { data: me, error, refetch } = useMe()
  const location = useLocation()
  const userId = me?.id
  const finish = useFinishOnboarding()
  // Si va avanti subito: se il salvataggio non riesce (senza rete), il benvenuto torna al prossimo avvio.
  const [skipped, setSkipped] = useState(false)

  useEffect(() => {
    if (userId) void syncPush().catch(() => undefined)
  }, [userId])

  // Al primo accesso il benvenuto, poi la pagina richiesta. Chi arriva da un invito prima entra nel gruppo.
  const welcome = me && !me.onboarded && !skipped && !location.pathname.startsWith('/invito')
  if (me && welcome) {
    return (
      <Onboarding
        onDone={() => {
          setSkipped(true)
          finish.mutate()
        }}
      />
    )
  }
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
