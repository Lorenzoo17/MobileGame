import type { Prize } from '../../../../shared/fishing.ts'

export const WATER = '#38b6f0'
export const FLOOR = '#f3dfb8'
export const INK = '#1d1445'

export const PRIZE_NAMES: Record<Prize, { one: string; many: string }> = {
  corona: { one: 'corona', many: 'corone' },
  stella: { one: 'stella', many: 'stelle' },
  pesce: { one: 'pesciolino', many: 'pesciolini' },
  papera: { one: 'papera', many: 'papere' },
  stivale: { one: 'stivale', many: 'stivali' },
  lattina: { one: 'lattina', many: 'lattine' },
}
