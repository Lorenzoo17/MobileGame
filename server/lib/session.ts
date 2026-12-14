import type { FastifyReply, FastifyRequest } from 'fastify'
import type { User } from '../models/user.ts'
import { SESSION_MS, type AuthService } from '../services/authService.ts'
import { AppError } from './errors.ts'

declare module 'fastify' {
  interface FastifyRequest {
    user: User | null
  }
}

/**
 * Cookie HttpOnly (illeggibili da JavaScript) e SameSite=Strict (mai inviati da altri siti).
 * In produzione viaggiano solo su HTTPS; il prefisso __Host- impedisce ad altri sottodomini di scriverli.
 */
export function createCookies(production: boolean) {
  const sessionName = production ? '__Host-sid' : 'sid'
  const options = { httpOnly: true, sameSite: 'strict', secure: production, path: '/' } as const

  return {
    readSession: (request: FastifyRequest) => request.cookies[sessionName],
    writeSession(reply: FastifyReply, sessionToken: string) {
      reply.setCookie(sessionName, sessionToken, { ...options, maxAge: SESSION_MS / 1000 })
    },
    clearSession(reply: FastifyReply) {
      reply.clearCookie(sessionName, options)
    },
  }
}

export type Cookies = ReturnType<typeof createCookies>

/** Riempie request.user oppure risponde 401. */
export const createRequireUser = (auth: AuthService, cookies: Cookies) => async (request: FastifyRequest) => {
  const token = cookies.readSession(request)
  request.user = token ? auth.authenticate(token) : null
  if (!request.user) throw new AppError(401, 'UNAUTHENTICATED', 'Accedi per continuare.')
}

/** Da usare solo nelle rotte protette da requireUser. */
export function currentUser(request: FastifyRequest): User {
  if (!request.user) throw new Error('Rotta senza requireUser')
  return request.user
}
