import cookie from '@fastify/cookie'
import helmet from '@fastify/helmet'
import rateLimit from '@fastify/rate-limit'
import fastifyStatic from '@fastify/static'
import Fastify, { type FastifyError } from 'fastify'
import { ZodError } from 'zod'
import type { ApiErrorCode, ApiErrorDto, SupportDto } from '../shared/api.ts'
import { createContext, type Clock } from './context.ts'
import type { Database } from './db/database.ts'
import type { GameRegistry } from './games/registry.ts'
import { AppError, forbidden } from './lib/errors.ts'
import type { Mailer } from './lib/mailer.ts'
import { createCookies, createRequireUser } from './lib/session.ts'
import { groupRoutes } from './routes/groupRoutes.ts'
import { meRoutes } from './routes/meRoutes.ts'
import { notificationRoutes } from './routes/notificationRoutes.ts'
import { playRoutes } from './routes/playRoutes.ts'
import { sessionRoutes } from './routes/sessionRoutes.ts'
import { socialRoutes } from './routes/socialRoutes.ts'
import { createAccountService } from './services/accountService.ts'
import { createAuthService } from './services/authService.ts'
import { createGroupService } from './services/groupService.ts'
import { createNotificationService } from './services/notificationService.ts'
import { createPlayService } from './services/playService.ts'
import { fillMissing } from './services/backfill.ts'
import { createProfileService } from './services/profileService.ts'
import { createSocialService } from './services/socialService.ts'

type Options = {
  db: Database
  /** I giochi che escono: di solito quelli pronti, con la rotazione settimanale. Nei test, a scelta. */
  games?: GameRegistry
  /** L'ora attuale: di solito Date.now. Nei test, una data a scelta. */
  clock?: Clock
  mailer: Mailer
  production?: boolean
  trustProxy?: boolean
  /** Cartella dell'app compilata; se manca, il server espone solo le API. */
  staticDir?: string
  logger?: boolean
  /** La chiave pubblica VAPID; senza, i telefoni non possono iscriversi alle notifiche. */
  vapidPublicKey?: string
  /** L'indirizzo a cui scrivere per assistenza, mostrato nelle impostazioni. */
  supportEmail?: string
}

const errorBody = (code: ApiErrorCode, message: string): ApiErrorDto => ({ error: { code, message } })

export async function buildApp(options: Options) {
  const { db, mailer, production = false, trustProxy = false, staticDir, logger = false, vapidPublicKey, supportEmail } = options
  const app = Fastify({ logger, trustProxy, bodyLimit: 10_000 })
  const ctx = createContext(db, options)
  fillMissing(ctx)
  const auth = createAuthService(ctx, mailer)
  const groups = createGroupService(ctx)
  const play = createPlayService(ctx)
  const social = createSocialService(ctx)
  const profile = createProfileService(ctx)
  const account = createAccountService(ctx)
  const notifications = createNotificationService(ctx, vapidPublicKey ?? null)
  const cookies = createCookies(production)

  app.removeContentTypeParser('text/plain') // accettiamo solo JSON
  app.decorateRequest('user', null)

  app.setErrorHandler((error: FastifyError | AppError | ZodError, request, reply) => {
    if (error instanceof AppError) return reply.code(error.status).send(errorBody(error.code, error.message))
    if (error instanceof ZodError) {
      return reply.code(400).send(errorBody('VALIDATION', error.issues[0]?.message ?? 'Dati non validi.'))
    }
    const status = error.statusCode ?? 500
    if (status === 429) {
      return reply.code(429).send(errorBody('RATE_LIMITED', 'Troppi tentativi. Aspetta un minuto e riprova.'))
    }
    if (status < 500) return reply.code(status).send(errorBody('VALIDATION', 'Richiesta non valida.'))
    request.log.error(error)
    return reply.code(500).send(errorBody('INTERNAL', 'Qualcosa non ha funzionato. Riprova tra poco.'))
  })

  await app.register(helmet, {
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        imgSrc: ["'self'", 'data:', 'blob:'],
        connectSrc: ["'self'", 'blob:'],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: null,
      },
    },
  })
  await app.register(rateLimit, { max: 300, timeWindow: '1 minute' })
  await app.register(cookie)

  await app.register(
    async (api) => {
      api.addHook('onRequest', async (request, reply) => {
        reply.header('Cache-Control', 'no-store')
        // Difesa CSRF, in aggiunta a SameSite: le modifiche devono partire dalla nostra stessa pagina.
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          const origin = request.headers.origin
          if (!origin || URL.parse(origin)?.host !== request.host) throw forbidden('Origine della richiesta non valida.')
        }
      })

      sessionRoutes(api, auth, cookies)
      api.get('/support', async (): Promise<SupportDto> => ({ email: supportEmail ?? null }))

      await api.register(async (privateApi) => {
        privateApi.addHook('onRequest', createRequireUser(auth, cookies))
        meRoutes(privateApi, auth, profile, account, cookies)
        groupRoutes(privateApi, groups)
        playRoutes(privateApi, play)
        socialRoutes(privateApi, social)
        notificationRoutes(privateApi, notifications)
      })
    },
    { prefix: '/api' },
  )

  if (staticDir) {
    await app.register(fastifyStatic, {
      root: staticDir,
      cacheControl: false,
      // Le copie compresse le prepara la build (vite.config.ts); dove mancano si manda il file com'è.
      preCompressed: true,
      setHeaders: (response, path) => {
        // I file in assets hanno un nome che cambia a ogni versione, quindi possono restare in cache.
        const cache = /[\\/]assets[\\/]/.test(path) ? 'public, max-age=31536000, immutable' : 'no-cache'
        response.header('Cache-Control', cache)
      },
    })
  }

  app.setNotFoundHandler((request, reply) => {
    const isPage = request.method === 'GET' && !/^\/(api|assets)\//.test(request.url)
    if (staticDir && isPage) return reply.sendFile('index.html')
    return reply.code(404).send(errorBody('NOT_FOUND', 'Pagina non trovata.'))
  })

  return app
}
