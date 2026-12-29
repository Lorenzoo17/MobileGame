import type { TrendDayDto } from '../../../shared/api.ts'

/*
 * I conti dei grafici della stagione, dalle partite di ogni giorno. Un valore per ogni giorno giocato nel gruppo:
 * chi quel giorno non c'era resta al valore di prima.
 */

export type Metric = 'gettoni' | 'posizione'

/** Il progresso si misura su quello di cinque giornate prima. */
const COMPARE_DAYS = 5

export type Series = { playerId: string; values: number[] }

function totals(trend: readonly TrendDayDto[], id: string): number[] {
  let sum = 0
  return trend.map(({ plays }) => (sum += plays.find((p) => p.playerId === id)?.points ?? 0))
}

/** L'andamento di tutti, nell'ordine in cui arrivano. */
export function seriesOf(trend: readonly TrendDayDto[], ids: readonly string[], metric: Metric): Series[] {
  const coins = ids.map((playerId) => ({ playerId, values: totals(trend, playerId) }))
  if (metric === 'gettoni') return coins
  return coins.map(({ playerId, values }) => ({
    playerId,
    // A pari gettoni si divide il posto, come in classifica.
    values: values.map((value, day) => 1 + coins.filter((other) => other.values[day]! > value).length),
  }))
}

/** Il giorno con cui si confronta: cinque giornate prima, o la prima della stagione. */
export const sinceOf = (day: number) => Math.max(0, day - COMPARE_DAYS)

/** Le tacche dell'asse, dal basso in alto; nella posizione il primo posto sta in cima. */
export function ticksOf(metric: Metric, series: readonly Series[], players: number): number[] {
  if (metric === 'posizione') return Array.from({ length: Math.max(2, players) }, (_, i) => Math.max(2, players) - i)
  const top = Math.max(40, ...series.flatMap((s) => s.values))
  const size = 10 ** Math.floor(Math.log10(top / 4))
  const step = [1, 2, 2.5, 5, 10].map((n) => n * size).find((n) => n * 4 >= top)!
  return [0, 1, 2, 3, 4].map((i) => i * step)
}

/** I giorni scritti sotto il grafico: il primo, l'ultimo e qualcuno in mezzo, senza affollarsi. */
export function labelsOf(dates: readonly string[], most = 5): number[] {
  const last = dates.length - 1
  if (last < 1) return [0]
  const n = Math.min(most - 1, last)
  return [...new Set(Array.from({ length: n + 1 }, (_, i) => Math.round((i * last) / n)))]
}
