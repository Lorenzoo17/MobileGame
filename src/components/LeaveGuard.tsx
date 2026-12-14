import { useBlocker } from 'react-router'
import { ConfirmDialog } from './ConfirmDialog.tsx'

type Props = {
  when: boolean
  /** Indirizzo sempre permesso, per esempio i risultati dopo l'invio. */
  except: string
  title: string
  text: string
}

/** Chiede conferma prima di lasciare una partita, anche con il tasto o il gesto "indietro" del telefono. */
export function LeaveGuard({ when, except, title, text }: Props) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      when && nextLocation.pathname !== currentLocation.pathname && nextLocation.pathname !== except,
  )
  if (blocker.state !== 'blocked') return null
  return (
    <ConfirmDialog
      title={title}
      text={text}
      confirmLabel="Esci"
      cancelLabel="Continua a giocare"
      pending={false}
      onConfirm={() => blocker.proceed()}
      onClose={() => blocker.reset()}
    />
  )
}
