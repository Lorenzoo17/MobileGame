/** ABCDEFGH → ABCD-EFGH */
export const formatCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`

const dayMonth = new Intl.DateTimeFormat('it', { day: 'numeric', month: 'long' })
export const formatDate = (timestamp: number) => dayMonth.format(timestamp)

const weekday = new Intl.DateTimeFormat('it', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
/** AAAA-MM-GG → "lunedì 14 dicembre" */
export const formatDay = (day: string) => weekday.format(Date.parse(day))

const list = new Intl.ListFormat('it', { type: 'conjunction' })
/** "Vale, Luca e Sara" */
export const formatNames = (names: string[]) => list.format(names)

/** Chi deve ancora giocare: "manca Luca", "mancano Luca e Sara", "mancate tu e Luca", "manchi solo tu". */
export function formatMissing(missing: { id: string; name: string }[], myId: string) {
  const others = missing.filter((p) => p.id !== myId).map((p) => p.name)
  if (others.length === missing.length) return `${others.length === 1 ? 'manca' : 'mancano'} ${formatNames(others)}`
  return others.length === 0 ? 'manchi solo tu' : `mancate ${formatNames(['tu', ...others])}`
}

const utcDay = new Intl.DateTimeFormat('it', { day: 'numeric', month: 'long', timeZone: 'UTC' })
/** Due giorni AAAA-MM-GG → "7–13 dicembre" oppure "28 dicembre – 3 gennaio" */
export function formatRange(start: string, end: string) {
  const sameMonth = start.slice(0, 7) === end.slice(0, 7)
  const last = utcDay.format(Date.parse(end))
  return sameMonth ? `${Number(start.slice(8))}–${last}` : `${utcDay.format(Date.parse(start))} – ${last}`
}
