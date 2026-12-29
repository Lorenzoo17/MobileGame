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

/** Il fondo delle pagine, come --field in global.css: serve in numeri per la barra del telefono. */
const fieldOf = (tint: string) =>
  `#${[1, 3, 5]
    .map((i) =>
      Math.round(parseInt(tint.slice(i, i + 2), 16) * 0.11 + 255 * 0.89)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`

/** Finché il componente è visibile, tutta l'app prende la tinta del gruppo. */
export function useGroupTheme(color: GroupColor | undefined) {
  useLayoutEffect(() => {
    if (!color) return
    const root = document.documentElement
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
    const original = meta?.content
    root.style.setProperty('--tint', GROUP_TINT[color])
    if (meta) meta.content = fieldOf(GROUP_TINT[color])
    return () => {
      root.style.removeProperty('--tint')
      if (meta && original) meta.content = original
    }
  }, [color])
}
