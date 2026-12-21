import { useSyncExternalStore } from 'react'

/*
 * Cosa si vuole sentire: la musica, i suoni, o niente. Vale per questo telefono, quindi resta qui e non va al server.
 */

export type AudioSettings = {
  music: boolean
  effects: boolean
  /** Tutto spento dal pulsante in alto: le due scelte restano ricordate per quando si riaccende. */
  muted: boolean
}

const KEY = 'tocca-a-te:audio'
const DEFAULTS: AudioSettings = { music: true, effects: true, muted: false }

function read(): AudioSettings {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    if (typeof saved !== 'object' || saved === null) return DEFAULTS
    const pick = (key: keyof AudioSettings) => {
      const value = (saved as Record<string, unknown>)[key]
      return typeof value === 'boolean' ? value : DEFAULTS[key]
    }
    return { music: pick('music'), effects: pick('effects'), muted: pick('muted') }
  } catch {
    // Memoria del browser spenta o illeggibile: si parte dalle scelte di base.
    return DEFAULTS
  }
}

let current = read()
const listeners = new Set<() => void>()

export const audioSettings = () => current
export const wantsMusic = () => current.music && !current.muted
export const wantsEffects = () => current.effects && !current.muted

export function onAudioSettings(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

function save(next: AudioSettings) {
  current = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Non si può salvare: la scelta vale finché l'app resta aperta.
  }
  listeners.forEach((listener) => listener())
}

/** Il pulsante in alto: tutto spento, o di nuovo come prima. Se le due scelte erano spente, le riaccende. */
export function toggleMuted() {
  const silent = !wantsMusic() && !wantsEffects()
  if (!silent) save({ ...current, muted: true })
  else save(current.music || current.effects ? { ...current, muted: false } : { music: true, effects: true, muted: false })
}

/** Una delle due scelte delle impostazioni. Accenderne una mentre è tutto spento riaccende solo quella. */
export function chooseAudio(which: 'music' | 'effects', on: boolean) {
  const base = current.muted ? { music: false, effects: false, muted: false } : current
  save({ ...base, [which]: on })
}

export const useAudioSettings = () => useSyncExternalStore(onAudioSettings, audioSettings)
