import { useEffect, useRef, useState } from 'react'
import { calm } from '../lib/calm.ts'

/** Quanto dura l'uscita: come nei fogli di stile delle finestre. */
const LEAVE_MS = 180

/** Una finestra che si apre appena compare. Per chiuderla si usa close: prima esce di scena, poi avvisa. */
export function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDialogElement>(null)
  const timer = useRef<number>(undefined)
  const [closing, setClosing] = useState(false)

  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => {
      clearTimeout(timer.current)
      dialog?.close()
    }
  }, [])

  const close = () => {
    clearTimeout(timer.current)
    setClosing(true)
    timer.current = window.setTimeout(
      () => {
        setClosing(false)
        onClose()
      },
      calm ? 0 : LEAVE_MS,
    )
  }
  return { ref, closing, close }
}
