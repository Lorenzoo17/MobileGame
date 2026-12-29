import { useSyncExternalStore } from 'react'

/*
 * «Riduci movimento»: ferma le animazioni che fanno solo scena. Di base segue l'impostazione del telefono;
 * scelto dalle impostazioni dell'app, vale per questo telefono. I fogli di stile lo leggono da html[data-calm].
 */

const KEY = 'tocca-a-te:movimento'
const system = window.matchMedia('(prefers-reduced-motion: reduce)')

function read(): boolean | null {
  try {
    const saved = localStorage.getItem(KEY)
    return saved === 'ridotto' ? true : saved === 'normale' ? false : null
  } catch {
    // Memoria del browser spenta: si segue il telefono.
    return null
  }
}

let chosen = read()
const listeners = new Set<() => void>()

/** Vero se il movimento è ridotto. Chi la importa vede sempre il valore di adesso, anche fuori da React. */
export let calm = false

function apply() {
  calm = chosen ?? system.matches
  document.documentElement.toggleAttribute('data-calm', calm)
  listeners.forEach((listener) => listener())
}

apply()
system.addEventListener('change', apply)

export function chooseCalm(on: boolean) {
  chosen = on
  try {
    localStorage.setItem(KEY, on ? 'ridotto' : 'normale')
  } catch {
    // Non si può salvare: la scelta vale finché l'app resta aperta.
  }
  apply()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const useCalm = () => useSyncExternalStore(subscribe, () => calm)
