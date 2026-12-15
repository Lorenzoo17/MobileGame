import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { reactionSchema } from '../../shared/api.ts'
import { currentUser } from '../lib/session.ts'
import type { SocialService } from '../services/socialService.ts'

const targetParams = z.object({ groupId: z.uuid(), userId: z.uuid() })
const reactionParams = targetParams.extend({ day: z.iso.date() })

export function socialRoutes(app: FastifyInstance, social: SocialService) {
  app.put('/groups/:groupId/challenges/:day/reactions/:userId', async (request, reply) => {
    const { groupId, day, userId } = reactionParams.parse(request.params)
    const { emoji } = reactionSchema.parse(request.body)
    social.react(groupId, currentUser(request).id, day, userId, emoji)
    return reply.code(204).send()
  })

  app.delete('/groups/:groupId/challenges/:day/reactions/:userId', async (request, reply) => {
    const { groupId, day, userId } = reactionParams.parse(request.params)
    social.react(groupId, currentUser(request).id, day, userId, null)
    return reply.code(204).send()
  })
}
