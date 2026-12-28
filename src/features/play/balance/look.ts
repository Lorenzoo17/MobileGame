import { ropeAt, windAt, type BalanceData, type Load, type LoadKind } from '../../../../shared/balance.ts'

/** Il cielo e il prato, che cambiano ogni due corde: mattina, tramonto, sera. */
export type Look = { sky: string; far: string; grass: string; grass2: string; path: string }
export const LOOKS: Look[] = [
  { sky: '#8fdcff', far: '#c9f0ff', grass: '#8fd477', grass2: '#82c96b', path: '#f3dfb8' },
  { sky: '#ffab7a', far: '#ffd9a0', grass: '#9cc268', grass2: '#8fb55e', path: '#ffd9a6' },
  { sky: '#3b3391', far: '#6a58c4', grass: '#3f7f86', grass2: '#387479', path: '#8f82cf' },
]
export const lookOf = (rope: number) => LOOKS[Math.floor(Math.max(0, rope) / 2) % LOOKS.length]!
/** La corda dove si è, o quella che comincia dopo la torre. */
export const nearRope = (data: BalanceData, x: number) => {
  const here = ropeAt(data, x)
  if (here >= 0) return here
  const next = data.ropes.findIndex(([from]) => from >= x)
  return next < 0 ? data.ropes.length - 1 : next
}

/** Il vento si annuncia un po' prima, con le foglie: da che parte spinge, e se spinge già. */
const [WARN_GUST, WARN_LOAD] = [2.6, 2.4]
export function windSoon(data: BalanceData, x: number) {
  const gust = data.gusts.find(([from, to]) => x > from - WARN_GUST && x < to)
  return gust ? { side: gust[2] > 0 ? (1 as const) : (-1 as const), now: windAt(data, x) !== 0 } : null
}
/** Le cose sull'asta, comprese quelle in arrivo e quelle che se ne vanno: come sta da -1 (arriva) a 0 (posata) a 1 (via). */
export function loadsNear(data: BalanceData, x: number): { load: Load; index: number; stage: number }[] {
  return data.loads.flatMap((load, index) => {
    const [from, to] = load
    if (x <= from - WARN_LOAD || x >= to + WARN_LOAD) return []
    return [{ load, index, stage: x < from ? (x - from) / WARN_LOAD : x > to ? (x - to) / WARN_LOAD : 0 }]
  })
}
export const LOAD_NAMES: Record<LoadKind, string> = { uccellino: 'Un uccellino!', gattino: 'Un gattino!', palloncini: 'Palloncini!' }
