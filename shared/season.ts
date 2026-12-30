/**
 * Regole della stagione, uguali per server e app.
 * Una stagione è un mese: tre settimane normali, poi gli ultimi sette giorni contro il boss.
 * Gettoni di una giornata = (10 per aver giocato + 10 per ogni amico battuto) × moltiplicatore della settimana.
 */

/** Quanto vale finire una partita, comunque sia andata. */
export const PLAY_COINS = 10
/** Quanto vale ogni amico battuto. */
export const BEAT_COINS = 10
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

/** Il giorno in cui i punti cominciano a valere di più, o null nell'ultima settimana. */
export function nextWeekStart(day: string): string | null {
  const id = seasonIdOf(day)
  const week = weekOf(day)
  if (week === 4) return null
  return week === 3 ? seasonDates(id).bossStartDate : `${id}-${pad(week * 7 + 1)}`
}

export const multiplierOf = (day: string) => MULTIPLIERS[weekOf(day) - 1]

export type PointsBreakdown = { play: number; friends: number; total: number }

/** I gettoni di una giornata e da dove arrivano. Chi abbandona non passa di qui: prende zero. */
export function pointsOf(beaten: number, day: string): PointsBreakdown {
  const friends = BEAT_COINS * beaten
  return { play: PLAY_COINS, friends, total: Math.round((PLAY_COINS + friends) * multiplierOf(day)) }
}

export const dayPoints = (beaten: number, day: string) => pointsOf(beaten, day).total
