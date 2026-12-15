import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import {
  codeSchema,
  createGroupSchema,
  decorationSchema,
  memberSchema,
  transferSchema,
  updateGroupSchema,
} from '../../shared/api.ts'
import { currentUser } from '../lib/session.ts'
import type { GroupService } from '../services/groupService.ts'

const groupParams = z.object({ groupId: z.uuid() })
const memberParams = groupParams.extend({ userId: z.uuid() })
const inviteParams = z.object({ code: codeSchema })
/** ?blocca=1: oltre a far uscire, impedisce di rientrare. */
const removeQuery = z.object({ blocca: z.literal('1').optional() })

export function groupRoutes(app: FastifyInstance, groups: GroupService) {
  app.get('/groups', async (request) => groups.list(currentUser(request).id))

  app.post('/groups', async (request, reply) => {
    const input = createGroupSchema.parse(request.body)
    reply.code(201)
    return groups.create(currentUser(request).id, input)
  })

  app.get('/groups/:groupId', async (request) => {
    const { groupId } = groupParams.parse(request.params)
    return groups.get(groupId, currentUser(request).id)
  })

  app.get('/groups/:groupId/goals', async (request) => {
    const { groupId } = groupParams.parse(request.params)
    return groups.goals(groupId, currentUser(request).id)
  })

  app.put('/groups/:groupId/decoration', async (request) => {
    const { groupId } = groupParams.parse(request.params)
    const { decoration } = decorationSchema.parse(request.body)
    return groups.setDecoration(groupId, currentUser(request).id, decoration)
  })

  app.patch('/groups/:groupId', async (request) => {
    const { groupId } = groupParams.parse(request.params)
    const input = updateGroupSchema.parse(request.body)
    return groups.update(groupId, currentUser(request).id, input)
  })

  app.post('/groups/:groupId/owner', async (request) => {
    const { groupId } = groupParams.parse(request.params)
    const { userId } = transferSchema.parse(request.body)
    return groups.transferOwnership(groupId, currentUser(request).id, userId)
  })

  app.delete('/groups/:groupId/blocked/:userId', async (request) => {
    const { groupId, userId } = memberParams.parse(request.params)
    return groups.unblock(groupId, currentUser(request).id, userId)
  })

  app.delete('/groups/:groupId', async (request, reply) => {
    const { groupId } = groupParams.parse(request.params)
    groups.delete(groupId, currentUser(request).id)
    return reply.code(204).send()
  })

  app.patch('/groups/:groupId/me', async (request) => {
    const { groupId } = groupParams.parse(request.params)
    const { name } = memberSchema.parse(request.body)
    return groups.rename(groupId, currentUser(request).id, name)
  })

  app.delete('/groups/:groupId/members/:userId', async (request, reply) => {
    const { groupId, userId } = memberParams.parse(request.params)
    const { blocca } = removeQuery.parse(request.query)
    groups.removeMember(groupId, currentUser(request).id, userId, blocca === '1')
    return reply.code(204).send()
  })

  app.post('/groups/:groupId/invite', async (request, reply) => {
    const { groupId } = groupParams.parse(request.params)
    reply.code(201)
    return groups.renewInvite(groupId, currentUser(request).id)
  })

  // Limite stretto: un codice d'invito non si deve poter indovinare a tentativi.
  const limited = { config: { rateLimit: { max: 20, timeWindow: '1 minute' } } }

  app.get('/invites/:code', limited, async (request) => {
    const { code } = inviteParams.parse(request.params)
    return groups.previewInvite(code, currentUser(request).id)
  })

  app.post('/invites/:code/accept', limited, async (request) => {
    const { code } = inviteParams.parse(request.params)
    const { name } = memberSchema.parse(request.body)
    return groups.acceptInvite(code, currentUser(request).id, name)
  })
}
