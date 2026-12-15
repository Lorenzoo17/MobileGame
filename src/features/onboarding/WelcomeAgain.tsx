import { useNavigate } from 'react-router'
import { Onboarding } from './Onboarding.tsx'

/** Il benvenuto rivisto dalle impostazioni: alla fine si torna lì. */
export function WelcomeAgain() {
  const navigate = useNavigate()
  return <Onboarding onDone={() => navigate('/impostazioni', { viewTransition: true })} />
}
