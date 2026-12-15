/**
 * Regole della stagione, uguali per server e app.
 * Una stagione è un mese: tre settimane normali, poi gli ultimi sette giorni contro il boss.
 * Ogni giorno si prendono punti per aver giocato e per ogni amico battuto; più la stagione avanza, più valgono.
 */

export const PLAY_POINTS = 10
export const BEAT_POINTS = 10
/** Prima, seconda, terza settimana e settimana del boss. */
export const MULTIPLIERS = [1, 1.25, 1.5, 1.75] as const
export const BOSS_DAYS = 7

export type SeasonWeek = 1 | 2 | 3 | 4

export type SeasonDates = {
  /** AAAA-MM */
  id: string
  startDate: string
  endDate: string
  /** Primo giorno della settimana del boss. */
  bossStartDate: string
}

const pad = (n: number) => String(n).padStart(2, '0')

export const seasonIdOf = (day: string) => day.slice(0, 7)

export function seasonDates(id: string): SeasonDates {
  const [year, month] = id.split('-').map(Number)
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return { id, startDate: `${id}-01`, endDate: `${id}-${pad(days)}`, bossStartDate: `${id}-${pad(days - BOSS_DAYS + 1)}` }
}

export function previousSeasonId(id: string) {
  const [year, month] = id.split('-').map(Number)
  return month === 1 ? `${year - 1}-12` : `${year}-${pad(month - 1)}`
}

/** Le settimane 1–3 partono dal primo del mese; la terza si allunga fino all'arrivo del boss. */
export function weekOf(day: string): SeasonWeek {
  if (day >= seasonDates(seasonIdOf(day)).bossStartDate) return 4
  return Math.min(3, Math.floor((Number(day.slice(8)) - 1) / 7) + 1) as SeasonWeek
}

export const multiplierOf = (day: string) => MULTIPLIERS[weekOf(day) - 1]

/** Punti di una giornata. Da soli si prendono solo quelli per aver giocato. */
export const dayPoints = (beaten: number, day: string) =>
  Math.round((PLAY_POINTS + BEAT_POINTS * beaten) * multiplierOf(day))
