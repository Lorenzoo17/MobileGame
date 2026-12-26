import { useEffect, type RefObject } from 'react'

/** Quello che si tocca con un clic normale: qui il telefono deve fare da sé. */
const CLICKABLE = 'a, button, input, label, select, textarea, dialog, [role="button"]'

/** Vero se il punto toccato sta in una zona che il gioco comanda da sé (touch-action: none). */
function isGameArea(target: Element, page: Element) {
  for (let el: Element | null = target; el && el !== page; el = el.parentElement) {
    if (getComputedStyle(el).touchAction === 'none') return true
  }
  return false
}

/**
 * Durante una partita si tiene premuto lo schermo a lungo: il telefono non deve aprire il menu, la lente
 * o «copia / seleziona». La selezione del testo la toglie già il CSS di Page (.fill).
 */
export function useSteadyTouch(ref: RefObject<HTMLElement | null>, active: boolean) {
  useEffect(() => {
    const page = ref.current
    if (!active || !page) return
    // Un testo selezionato prima di cominciare resterebbe lì, con il suo menu.
    window.getSelection()?.removeAllRanges()
    const stop = (event: Event) => event.preventDefault()
    const touch = (event: TouchEvent) => {
      const target = event.target as Element
      if (event.cancelable && !target.closest(CLICKABLE) && isGameArea(target, page)) event.preventDefault()
    }
    page.addEventListener('contextmenu', stop)
    page.addEventListener('selectstart', stop)
    // React ascolta i tocchi in modo passivo: da lì non si possono fermare.
    page.addEventListener('touchstart', touch, { passive: false })
    return () => {
      page.removeEventListener('contextmenu', stop)
      page.removeEventListener('selectstart', stop)
      page.removeEventListener('touchstart', touch)
    }
  }, [ref, active])
}
