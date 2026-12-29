import type { Context } from '../context.ts'
import { createTurns } from './turns.ts'

type Needs = Pick<Context, 'daos' | 'clock' | 'games'>

/**
 * Segna quando hanno giocato tutti quelli che sono nel gruppo, e chiude la sfida quando nessuno ha più tentativi.
 * Va chiamata dopo ogni consegna e quando qualcuno esce. Se poi entra qualcuno, la sfida di oggi si riapre (vedi sotto).
 */
export function createClosing({ daos, clock, games }: Needs) {
  const { groups, results, challenges } = daos
  const turns = createTurns({ daos, games })
  return (groupId: string, day: string) => {
    const challenge = challenges.find(groupId, day)
    if (!challenge || challenge.closedAt !== null) return
    const members = groups.listMembers(groupId)
    const played = new Set(results.listScores(groupId, day, day).map((r) => r.userId))
    if (played.size === 0 || !members.every((m) => played.has(m.id))) return
    challenges.markFull(groupId, day, clock())
    const finished = turns.finishedBy(challenge)
    if (members.every((m) => finished.has(m.id))) challenges.close(groupId, day, clock())
  }
}

/**
 * Riapre la sfida chiusa in anticipo se nel gruppo c'è qualcuno che può ancora giocarla: chi entra
 * quando hanno già giocato tutti gioca anche lui la sfida di oggi. Le mosse degli altri tornano nascoste
 * a chi non ha giocato, e i punti tornano provvisori. Va usata solo per oggi: i giorni passati restano chiusi.
 * Restituisce true se l'ha riaperta.
 */
export function createReopening({ daos, games }: Pick<Needs, 'daos' | 'games'>) {
  const { groups, results, challenges } = daos
  const turns = createTurns({ daos, games })
  return (groupId: string, today: string) => {
    const challenge = challenges.find(groupId, today)
    if (!challenge || challenge.closedAt === null) return false
    const members = groups.listMembers(groupId)
    const finished = turns.finishedBy(challenge)
    if (members.every((m) => finished.has(m.id))) return false
    const played = new Set(results.listScores(groupId, today, today).map((r) => r.userId))
    challenges.reopen(
      groupId,
      today,
      members.every((m) => played.has(m.id)),
    )
    return true
  }
}
