import type { Daos } from '../dao/index.ts'

/**
 * Chiude la sfida di un giorno quando l'hanno giocata tutti quelli che sono nel gruppo.
 * Va chiamata dopo ogni consegna e quando qualcuno esce. Una volta chiusa resta chiusa.
 */
export function createClosing({ groups, results, challenges }: Pick<Daos, 'groups' | 'results' | 'challenges'>) {
  return (groupId: string, day: string) => {
    const challenge = challenges.find(groupId, day)
    if (!challenge || challenge.closedAt !== null) return
    const played = new Set(results.listBetween(groupId, day, day).map((r) => r.userId))
    if (played.size > 0 && groups.listMembers(groupId).every((m) => played.has(m.id))) {
      challenges.close(groupId, day, Date.now())
    }
  }
}
