import { useLocation, useNavigate } from 'react-router'
import { backFrom } from '../profile/PlayerLink.tsx'
import { Onboarding } from './Onboarding.tsx'

/** Il benvenuto rivisto dalle impostazioni: alla fine si torna lì. */
export function WelcomeAgain() {
  const navigate = useNavigate()
  const back = backFrom(useLocation().state, '/') ?? '/impostazioni'
  return <Onboarding onDone={() => navigate(back, { viewTransition: true })} />
}
