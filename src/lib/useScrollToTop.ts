import { useLayoutEffect } from 'react'
import { useLocation } from 'react-router'

/** Ogni schermata si apre dall'inizio, anche tornando indietro. */
export function useScrollToTop() {
  const { pathname } = useLocation()

  useLayoutEffect(() => {
    // Altrimenti il browser rimette da solo la posizione precedente.
    history.scrollRestoration = 'manual'
    window.scrollTo(0, 0)
  }, [pathname])
}
