import type { FastifyInstance } from 'fastify'
import { deleteAccountSchema, updateProfileSchema, type MeDto, type ProfileDto } from '../../shared/api.ts'
import { currentUser, type Cookies } from '../lib/session.ts'
import type { AccountService } from '../services/accountService.ts'
import type { AuthService } from '../services/authService.ts'
import type { ProfileService } from '../services/profileService.ts'

export function meRoutes(
  app: FastifyInstance,
  auth: AuthService,
  profile: ProfileService,
  account: AccountService,
  cookies: Cookies,
) {
  app.delete('/me', { config: { rateLimit: { max: 5, timeWindow: '1 minute' } } }, async (request, reply) => {
    const { email } = deleteAccountSchema.parse(request.body)
    account.delete(currentUser(request), email)
    cookies.clearSession(reply)
    return reply.code(204).send()
  })

  app.get('/me/profile', async (request): Promise<ProfileDto> => profile.get(currentUser(request).id))

  app.get('/me', async (request): Promise<MeDto> => auth.toMeDto(currentUser(request)))

  app.patch('/me', async (request): Promise<MeDto> => {
    const { avatar } = updateProfileSchema.parse(request.body)
    return auth.toMeDto(auth.updateAvatar(currentUser(request), avatar))
  })
}
