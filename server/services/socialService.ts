import type { ReactionEmoji } from '../../shared/api.ts'
import type { Context } from '../context.ts'
import { forbidden, notFound } from '../lib/errors.ts'
import { createMembership } from './membership.ts'

/** Reazioni ai risultati degli amici. */
export function createSocialService({ daos, clock }: Context) {
  const { results, challenges, social } = daos
  const { requireMember } = createMembership(daos)

  return {
    /** Reagisce al risultato di un amico (emoji null = toglie la reazione). */
    react(groupId: string, userId: string, day: string, targetId: string, emoji: ReactionEmoji | null) {
      requireMember(groupId, userId)
      if (targetId === userId) throw forbidden('Le reazioni sono per i risultati degli amici.')
      const challenge = challenges.find(groupId, day)
      const played = results.listBetween(groupId, day, day).map((r) => r.userId)
      if (!challenge || !played.includes(targetId)) throw notFound('Questo risultato non esiste.')
      if (emoji) social.setReaction(groupId, day, { toUser: targetId, fromUser: userId, emoji }, clock())
      else social.removeReaction(groupId, day, targetId, userId)
    },
  }
}

export type SocialService = ReturnType<typeof createSocialService>
