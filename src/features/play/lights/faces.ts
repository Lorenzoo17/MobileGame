import type { AvatarDto } from '../../../../shared/api.ts'

/** Le sei facce dell'insegna, nel loro posto fisso: tre in alto, tre in basso. Sagome e colori tutti diversi. */
export const FACES: readonly (AvatarDto & { name: string })[] = [
  { shape: 'tondo', color: 'sole', name: 'la faccia tonda' },
  { shape: 'quadro', color: 'corallo', name: 'la faccia quadrata' },
  { shape: 'fiore', color: 'rosa', name: 'il fiore' },
  { shape: 'fantasma', color: 'cielo', name: 'il fantasma' },
  { shape: 'trifoglio', color: 'lime', name: 'il trifoglio' },
  { shape: 'goccia', color: 'arancio', name: 'la goccia' },
]
