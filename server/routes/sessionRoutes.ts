import type { FastifyInstance } from 'fastify'
import { loginSchema, requestCodeSchema, type MeDto } from '../../shared/api.ts'
import type { Cookies } from '../lib/session.ts'
import type { AuthService } from '../services/authService.ts'

export function sessionRoutes(app: FastifyInstance, auth: AuthService, cookies: Cookies) {
  const limited = { config: { rateLimit: { max: 10, timeWindow: '1 minute' } } }

  app.post('/session/code', limited, async (request, reply) => {
    const { email } = requestCodeSchema.parse(request.body)
    await auth.sendCode(email)
    return reply.code(204).send()
  })

  app.post('/session', limited, async (request, reply): Promise<MeDto> => {
    const { email, code } = loginSchema.parse(request.body)
    const { user, sessionToken } = auth.login(email, code)
    const previous = cookies.readSession(request)
    if (previous) auth.logout(previous)
    cookies.writeSession(reply, sessionToken)
    return auth.toMeDto(user)
  })

  app.delete('/session', async (request, reply) => {
    const token = cookies.readSession(request)
    if (token) auth.logout(token)
    cookies.clearSession(reply)
    return reply.code(204).send()
  })
}
