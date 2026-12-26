/**
 * I colori delle arene, a giro: il cielo attorno, i due toni delle mattonelle e il bordo della piattaforma.
 * Le mattonelle sono sempre viola: è l'unico colore che nessun avatar ha, e il territorio di tutti si vede bene.
 */
export type Look = { sky: [top: string, bottom: string]; cloud: string; tile: string; tile2: string; side: string }
export const LOOKS: Look[] = [
  { sky: ['#4bb8f5', '#a6e3ff'], cloud: '#ffffff', tile: '#cbbcf3', tile2: '#bfaeed', side: '#7f69c4' },
  { sky: ['#ff9f7c', '#ffd9a0'], cloud: '#fff1e0', tile: '#d5b6e6', tile2: '#c9a7dd', side: '#94619f' },
  { sky: ['#2f2a72', '#6a55c9'], cloud: '#8a78dd', tile: '#a99ce6', tile2: '#9c8edd', side: '#54459f' },
  { sky: ['#26a99a', '#9ff0d0'], cloud: '#eafff7', tile: '#c2b6e9', tile2: '#b5a8e0', side: '#6d6aa9' },
]
export const lookOf = (arena: number) => LOOKS[arena % LOOKS.length]!

export const INK = '#1d1445'
export const DANGER = '#ff3b4e'
