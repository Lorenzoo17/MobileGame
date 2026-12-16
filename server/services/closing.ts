import type { Context } from '../context.ts'

/**
 * Chiude la sfida di un giorno quando l'hanno giocata tutti quelli che sono nel gruppo.
 * Va chiamata dopo ogni consegna e quando qualcuno esce. Se poi entra qualcuno, la sfida di oggi si riapre (vedi sotto).
 */
export function createClosing({ daos: { groups, results, challenges }, clock }: Pick<Context, 'daos' | 'clock'>) {
  return (groupId: string, day: string) => {
    const challenge = challenges.find(groupId, day)
    if (!challenge || challenge.closedAt !== null) return
    const played = new Set(results.listBetween(groupId, day, day).map((r) => r.userId))
    if (played.size > 0 && groups.listMembers(groupId).every((m) => played.has(m.id))) {
      challenges.close(groupId, day, clock())
    }
  }
}

/**
 * Riapre la sfida chiusa in anticipo se nel gruppo c'è qualcuno che non l'ha ancora giocata: chi entra
 * quando hanno già giocato tutti gioca anche lui la sfida di oggi. Le mosse degli altri tornano nascoste
 * a chi non ha giocato, e i punti tornano provvisori. Va usata solo per oggi: i giorni passati restano chiusi.
 * Restituisce true se l'ha riaperta.
 */
export function createReopening({ daos: { groups, results, challenges } }: Pick<Context, 'daos'>) {
  return (groupId: string, today: string) => {
    const challenge = challenges.find(groupId, today)
    if (!challenge || challenge.closedAt === null) return false
    const played = new Set(results.listBetween(groupId, today, today).map((r) => r.userId))
    if (groups.listMembers(groupId).every((m) => played.has(m.id))) return false
    challenges.reopen(groupId, today)
    return true
  }
}
