import type { FastifyInstance } from 'fastify'
import { updateProfileSchema, type MeDto } from '../../shared/api.ts'
import { currentUser } from '../lib/session.ts'
import type { AuthService } from '../services/authService.ts'

export function meRoutes(app: FastifyInstance, auth: AuthService) {
  app.get('/me', async (request): Promise<MeDto> => auth.toMeDto(currentUser(request)))

  app.patch('/me', async (request): Promise<MeDto> => {
    const { avatar } = updateProfileSchema.parse(request.body)
    return auth.toMeDto(auth.updateAvatar(currentUser(request), avatar))
  })
}
