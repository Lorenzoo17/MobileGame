import type { SeasonChoice } from '../../shared/api.ts'
import { previousSeasonId, seasonDates, seasonIdOf, type SeasonDates } from '../../shared/season.ts'

const DAY_MS = 86_400_000

/** Giorno corrente nel fuso indicato, AAAA-MM-GG. */
export const dayIn = (timeZone: string, now: number) =>
  new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)

export const addDays = (day: string, amount: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + amount * DAY_MS).toISOString().slice(0, 10)

/** 0 = lunedì … 6 = domenica. */
export const weekdayOf = (day: string) => (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7

/** La stagione in corso (il mese di oggi) o quella prima. */
export function seasonOf(today: string, choice: SeasonChoice): SeasonDates {
  const current = seasonIdOf(today)
  return seasonDates(choice === 'current' ? current : previousSeasonId(current))
}

/** Di quanto l'ora del fuso è avanti rispetto a UTC, in quell'istante. */
function offsetAt(timeZone: string, instant: number) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    })
      .formatToParts(instant)
      .map((p) => [p.type, Number(p.value)]),
  )
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second) - instant
}

/** L'istante in cui comincia un giorno nel fuso del gruppo, anche nei giorni del cambio d'ora. */
export function startOfDay(day: string, timeZone: string) {
  const midnightUtc = Date.parse(`${day}T00:00:00Z`)
  const guess = midnightUtc - offsetAt(timeZone, midnightUtc)
  return midnightUtc - offsetAt(timeZone, guess)
}

/** Minuti passati dalla mezzanotte, in quell'istante e in quel fuso. */
export function minuteIn(timeZone: string, now: number) {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', hour: 'numeric', minute: 'numeric' }).formatToParts(now)
  const value = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0)
  return value('hour') * 60 + value('minute')
}
