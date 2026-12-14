import { useLayoutEffect } from 'react'
import type { AvatarColor, GroupColor } from '../../shared/avatar.ts'

export const AVATAR_FILL: Record<AvatarColor, string> = {
  sole: '#ffd43b',
  corallo: '#ff8270',
  menta: '#4be0b0',
  cielo: '#74ccff',
  rosa: '#ffa6d5',
  lime: '#c6ee52',
  arancio: '#ffa63d',
  latte: '#fff4e0',
}

/** Tutti abbastanza scuri da reggere il testo bianco. */
export const GROUP_TINT: Record<GroupColor, string> = {
  viola: '#7a2fb5',
  petrolio: '#0a7570',
  cobalto: '#1f5fd6',
  lampone: '#c42a67',
  bosco: '#1f7a3e',
  terracotta: '#b5460f',
}

/** Bordo per i colori chiari degli avatar, che sul bianco si perderebbero. */
export const edgeOf = (fill: string) => `color-mix(in oklab, ${fill}, #1d1445 24%)`

/** Lo stesso tendone, in fiera e dentro al gruppo: il browser anima il passaggio da uno all'altro. */
export const awningName = (groupId: string) => `tendone-${groupId}`

/** Finché il componente è visibile, la schermata è bianca con i dettagli del colore del gruppo. */
export function useGroupTheme(color: GroupColor | undefined, groupId?: string) {
  useLayoutEffect(() => {
    if (!color) return
    const root = document.documentElement
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const original = meta?.content
    root.dataset.group = color
    root.style.setProperty('--tint', GROUP_TINT[color])
    if (groupId) root.style.setProperty('--awning', awningName(groupId))
    if (meta) meta.content = GROUP_TINT[color]
    return () => {
      delete root.dataset.group
      root.style.removeProperty('--tint')
      root.style.removeProperty('--awning')
      if (meta && original) meta.content = original
    }
  }, [color, groupId])
}
