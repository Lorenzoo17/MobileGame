import type { SeasonChoice } from '../../shared/api.ts'

const DAY_MS = 86_400_000

/** Giorno corrente nel fuso indicato, AAAA-MM-GG. */
export const dayIn = (timeZone: string, now: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)

export const addDays = (day: string, amount: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + amount * DAY_MS).toISOString().slice(0, 10)

/** 0 = lunedì … 6 = domenica. */
export const weekdayOf = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7

/** Una stagione va da lunedì a domenica. */
export function seasonOf(today: string, choice: SeasonChoice) {
  const monday = addDays(today, -weekdayOf(today))
  const startDate = choice === 'current' ? monday : addDays(monday, -7)
  return { startDate, endDate: addDays(startDate, 6) }
}
