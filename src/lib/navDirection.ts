/** Come entra la schermata nuova: da destra andando avanti, da sinistra tornando indietro, di lato fra le schede. */
export type NavMotion = 'forward' | 'back' | 'next' | 'prev' | 'fade'

const TABS = ['', 'classifica', 'amici']

/** Quanto è "dentro" una pagina: serve solo a capire se si va avanti o si torna. */
const DEPTH: Record<string, number> = {
  profilo: 2,
  sfide: 2,
  impostazioni: 3,
  prova: 3,
  gioca: 3,
  bancone: 4,
  membri: 4,
  personaggio: 4,
  benvenuto: 5,
}

function placeOf(path: string) {
  const parts = path.split('/').filter(Boolean)
  const group = parts[0] === 'gruppi' && parts[1] !== 'nuovo' ? parts[1] : undefined
  const inside = group ? parts.slice(2) : parts
  const tab = group && inside.length < 2 ? TABS.indexOf(inside[0] ?? '') : -1
  const known = DEPTH[inside.at(-1) ?? ''] ?? DEPTH[inside[0] ?? '']
  return { group, tab, depth: known ?? (group && tab < 0 ? 2 : parts.length === 0 ? 0 : tab >= 0 ? 1 : inside.length) }
}

export function navDirection(from: string, to: string): NavMotion {
  const a = placeOf(from)
  const b = placeOf(to)
  if (a.group === b.group && a.tab >= 0 && b.tab >= 0 && a.tab !== b.tab) return b.tab > a.tab ? 'next' : 'prev'
  // Finita la partita, i risultati sono il passo dopo.
  if (from === `${to}/gioca`) return 'forward'
  return b.depth > a.depth ? 'forward' : b.depth < a.depth ? 'back' : 'fade'
}
