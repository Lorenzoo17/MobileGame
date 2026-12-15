import type { ReactionEmoji } from '../../shared/api.ts'
import type { Daos } from '../dao/index.ts'
import { AppError, forbidden, notFound } from '../lib/errors.ts'
import { dayIn } from '../lib/season.ts'
import { isClosed } from './leaderboard.ts'
import { createMembership } from './membership.ts'

/** Reazioni ai risultati degli amici. */
export function createSocialService(daos: Daos) {
  const { results, challenges, social } = daos
  const { requireMember } = createMembership(daos)

  return {
    /**
     * Reagisce al risultato di un amico (emoji null = toglie la reazione).
     * Solo chi può già vedere i risultati di quel giorno: aver giocato, o sfida chiusa.
     */
    react(groupId: string, userId: string, day: string, targetId: string, emoji: ReactionEmoji | null) {
      const group = requireMember(groupId, userId)
      if (targetId === userId) throw forbidden('Le reazioni sono per i risultati degli amici.')
      const challenge = challenges.find(groupId, day)
      const played = results.listBetween(groupId, day, day).map((r) => r.userId)
      if (!challenge || !played.includes(targetId)) throw notFound('Questo risultato non esiste.')
      if (!isClosed(challenge, dayIn(group.timeZone, Date.now())) && !played.includes(userId)) {
        throw new AppError(403, 'PLAY_FIRST', 'Prima gioca la tua partita, poi potrai reagire.')
      }
      if (emoji) social.setReaction(groupId, day, { toUser: targetId, fromUser: userId, emoji }, Date.now())
      else social.removeReaction(groupId, day, targetId, userId)
    },
  }
}

export type SocialService = ReturnType<typeof createSocialService>
