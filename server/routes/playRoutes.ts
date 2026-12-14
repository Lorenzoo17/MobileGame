import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { ferryMoveSchema, seasonSchema } from '../../shared/api.ts'
import { currentUser } from '../lib/session.ts'
import type { PlayService } from '../services/playService.ts'

const groupParams = z.object({ groupId: z.uuid() })
const dayParams = groupParams.extend({ day: z.iso.date() })
const leaderboardQuery = z.object({ season: seasonSchema.default('current') })

export function playRoutes(app: FastifyInstance, play: PlayService) {
  app.get('/groups/:groupId/today', async (request) => {
    const { groupId } = groupParams.parse(request.params)
    return play.today(groupId, currentUser(request).id)
  })

  app.get('/groups/:groupId/challenges/:day', async (request) => {
    const { groupId, day } = dayParams.parse(request.params)
    return play.challenge(groupId, currentUser(request).id, day)
  })

  app.get('/groups/:groupId/challenges/:day/results', async (request) => {
    const { groupId, day } = dayParams.parse(request.params)
    return play.results(groupId, currentUser(request).id, day)
  })

  app.post('/groups/:groupId/challenges/:day/results', async (request, reply) => {
    const { groupId, day } = dayParams.parse(request.params)
    const move = ferryMoveSchema.parse(request.body)
    reply.code(201)
    return play.submit(groupId, currentUser(request).id, day, move)
  })

  app.get('/groups/:groupId/leaderboard', async (request) => {
    const { groupId } = groupParams.parse(request.params)
    const { season } = leaderboardQuery.parse(request.query)
    return play.leaderboard(groupId, currentUser(request).id, season)
  })
}
