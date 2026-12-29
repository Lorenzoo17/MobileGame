import type { FastifyInstance } from 'fastify'
import { z } from 'zod'
import { seasonSchema } from '../../shared/api.ts'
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
    // La forma della mossa dipende dal gioco del giorno: la controlla il suo modulo.
    const result = play.submit(groupId, currentUser(request).id, day, request.body)
    reply.code(201)
    return result
  })

  // Giochi a tempo: un turno alla volta. Il tempo lo conta il server.
  app.get('/groups/:groupId/challenges/:day/attempt', async (request) => {
    const { groupId, day } = dayParams.parse(request.params)
    return play.rounds.state(groupId, currentUser(request).id, day)
  })

  app.post('/groups/:groupId/challenges/:day/attempt/next', async (request) => {
    const { groupId, day } = dayParams.parse(request.params)
    return play.rounds.next(groupId, currentUser(request).id, day, request.body)
  })

  app.post('/groups/:groupId/challenges/:day/attempt/move', async (request) => {
    const { groupId, day } = dayParams.parse(request.params)
    return play.rounds.move(groupId, currentUser(request).id, day, request.body)
  })

  // La prova del gioco di oggi: una sola. Si gioca tutta sul telefono; qui si segna che è stata usata.
  app.post('/groups/:groupId/practice', async (request, reply) => {
    const { groupId } = groupParams.parse(request.params)
    play.startPractice(groupId, currentUser(request).id)
    reply.code(204)
  })

  app.get('/groups/:groupId/leaderboard', async (request) => {
    const { groupId } = groupParams.parse(request.params)
    const { season } = leaderboardQuery.parse(request.query)
    return play.leaderboard(groupId, currentUser(request).id, season)
  })
}
