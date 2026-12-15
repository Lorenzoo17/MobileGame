import { createContext, useContext } from 'react'
import type { MeDto } from '../../../shared/api.ts'

/**
 * Chi sta usando l'app, messo a disposizione da RequireUser.
 * Sta in un file a parte: modificando RequireUser durante lo sviluppo, Vite lo ricarica
 * senza ricreare il contesto, e le pagine aperte continuano a trovarlo.
 */
export const CurrentUser = createContext<MeDto | null>(null)

/** Disponibile in tutte le pagine dentro RequireUser. */
export function useCurrentUser(): MeDto {
  const user = useContext(CurrentUser)
  if (!user) throw new Error('useCurrentUser va usato dentro RequireUser')
  return user
}
