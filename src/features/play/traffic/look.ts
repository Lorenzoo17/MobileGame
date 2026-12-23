import type { Kind } from '../../../../shared/traffic.ts'

/** Le tinte dei veicoli, a giro: due vicini non sono mai uguali. */
const COATS = ['#ff8270', '#74ccff', '#ffd43b', '#ffa6d5', '#4be0b0', '#ffa63d'] as const
export const coatOf = (n: number, kind: Kind) =>
  kind === 'trenino' ? '#e5484d' : kind === 'furgone' ? '#fff4e0' : COATS[(n * 5 + Math.floor(n / 6)) % COATS.length]!

export const ROAD = '#6a6394'
export const LAWN = '#a5dc84'
export const PAVING = '#f3dfb8'
export const INK = '#1d1445'

export const KIND_NAMES: Record<Kind, { one: string; many: string; un: string }> = {
  auto: { one: 'macchinina', many: 'macchinine', un: 'una macchinina' },
  bici: { one: 'bicicletta', many: 'biciclette', un: 'una bicicletta' },
  furgone: { one: 'furgone', many: 'furgoni', un: 'un furgone' },
  kart: { one: 'autoscontro', many: 'autoscontri', un: 'un autoscontro' },
  trenino: { one: 'trenino', many: 'trenini', un: 'un trenino' },
  persona: { one: 'pedone', many: 'pedoni', un: 'un pedone' },
}
