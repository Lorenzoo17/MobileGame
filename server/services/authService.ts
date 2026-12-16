import { randomInt, randomUUID } from 'node:crypto'
import type { AvatarDto, MeDto } from '../../shared/api.ts'
import { AVATAR_COLORS, AVATAR_SHAPES } from '../../shared/avatar.ts'
import type { Context } from '../context.ts'
import { AppError } from '../lib/errors.ts'
import type { Mailer } from '../lib/mailer.ts'
import { createLoginCode, createToken, hashToken } from '../lib/tokens.ts'
import type { User } from '../models/user.ts'

export const SESSION_MS = 90 * 86_400_000
const CODE_MS = 10 * 60_000
const RESEND_MS = 60_000
const HOUR_MS = 60 * 60_000
const MAX_CODES_PER_HOUR = 5
const MAX_ATTEMPTS = 5

export function createAuthService({ daos: { users, sessions, loginCodes, groups }, clock }: Context, mailer: Mailer) {
  const randomAvatar = (): AvatarDto => ({
    shape: AVATAR_SHAPES[randomInt(AVATAR_SHAPES.length)],
    color: AVATAR_COLORS[randomInt(AVATAR_COLORS.length)],
  })

  const hashCode = (email: string, code: string) => hashToken(`${email}:${code}`)

  return {
    /** La risposta è la stessa che l'account esista o no: così nessuno può scoprire chi è iscritto. */
    async sendCode(email: string) {
      const now = clock()
      loginCodes.deleteOlderThan(now - HOUR_MS)
      const { sent, last } = loginCodes.recentFor(email)
      if (last !== null && now - last < RESEND_MS) {
        throw new AppError(429, 'RATE_LIMITED', 'Ti abbiamo appena mandato un codice. Aspetta un minuto prima di chiederne un altro.')
      }
      if (sent >= MAX_CODES_PER_HOUR) {
        throw new AppError(429, 'RATE_LIMITED', 'Hai chiesto troppi codici. Riprova tra un’ora.')
      }

      const code = createLoginCode()
      loginCodes.insert(email, hashCode(email, code), now + CODE_MS, now)
      try {
        await mailer.sendLoginCode(email, code)
      } catch (error) {
        loginCodes.delete(email, hashCode(email, code)) // non è arrivato: si può riprovare subito
        console.error('Invio email non riuscito:', error)
        throw new AppError(502, 'EMAIL_FAILED', 'Non riusciamo a mandare l’email. Controlla l’indirizzo e riprova.')
      }
    },

    /** Chi dimostra di leggere quell'email entra; se è la prima volta, l'account nasce adesso. */
    login(email: string, code: string) {
      const now = clock()
      if (!loginCodes.consume(email, hashCode(email, code), now, MAX_ATTEMPTS)) {
        throw new AppError(401, 'CODE_INVALID', 'Codice sbagliato o scaduto. Ricontrollalo o fattene mandare un altro.')
      }
      let user = users.findByEmail(email)
      if (!user) {
        user = { id: randomUUID(), email, avatar: randomAvatar(), createdAt: now, onboardedAt: null }
        users.insert(user)
      }
      sessions.deleteExpired(now)
      const sessionToken = createToken()
      sessions.insert(hashToken(sessionToken), user.id, now + SESSION_MS)
      return { user, sessionToken }
    },

    logout(sessionToken: string) {
      sessions.delete(hashToken(sessionToken))
    },

    authenticate(sessionToken: string): User | null {
      return sessions.findUser(hashToken(sessionToken), clock())
    },

    updateAvatar(user: User, avatar: AvatarDto): User {
      users.updateAvatar(user.id, avatar)
      return { ...user, avatar }
    },

    finishOnboarding(user: User): User {
      users.markOnboarded(user.id, clock())
      return { ...user, onboardedAt: user.onboardedAt ?? clock() }
    },

    toMeDto: ({ id, email, avatar, onboardedAt }: User): MeDto => ({
      id,
      email,
      avatar,
      lastName: groups.findLastName(id),
      onboarded: onboardedAt !== null,
    }),
  }
}

export type AuthService = ReturnType<typeof createAuthService>
