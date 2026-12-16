import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { emailSchema } from '../shared/api.ts'
import { buildApp } from './app.ts'
import { openDatabase } from './db/database.ts'
import { createContext } from './context.ts'
import { consoleMailer, createSmtpMailer } from './lib/mailer.ts'
import { createWebPushSender, loadVapidKeys } from './lib/push.ts'
import { createDailyChallenge } from './services/dailyChallenge.ts'
import { createPushScheduler, TICK_MS } from './services/pushScheduler.ts'
import { createRounds } from './services/rounds.ts'
import { ARCHIVE_MS, createSeasonArchive } from './services/seasonArchive.ts'

const root = join(import.meta.dirname, '..')
const production = process.argv.includes('--production')
const staticDir = join(root, 'dist')

if (production && !existsSync(staticDir)) {
  console.error('Manca la cartella dist: esegui prima "npm run build".')
  process.exit(1)
}

// "console" mostra i codici nel terminale invece di spedirli: in produzione va chiesto apposta.
const smtpUrl = process.env.SMTP_URL ?? (production ? '' : 'console')
if (!smtpUrl) {
  console.error('Manca SMTP_URL: senza, nessuno può ricevere il codice per entrare. Vedi .env.example.')
  process.exit(1)
}
const mailer =
  smtpUrl === 'console' ? consoleMailer : createSmtpMailer(smtpUrl, process.env.MAIL_FROM ?? 'Tocca a te <noreply@localhost>')

const databasePath = process.env.DATABASE_PATH ?? join(root, 'data', 'app.db')
const db = openDatabase(databasePath)
const vapid = loadVapidKeys(dirname(databasePath))
const app = await buildApp({
  db,
  mailer,
  production,
  // Da attivare solo se davanti c'è un proxy fidato che imposta X-Forwarded-*.
  trustProxy: process.env.TRUST_PROXY === '1',
  staticDir: production ? staticDir : undefined,
  logger: production,
  vapidPublicKey: vapid.publicKey,
  supportEmail: emailSchema.safeParse(process.env.SUPPORT_EMAIL).data,
})

// Le notifiche della sfida del giorno: un controllo al minuto. Prima si chiudono le partite a tempo
// abbandonate, così chi ha perso la sfida non riceve il promemoria di giocarla.
const ctx = createContext(db)
const rounds = createRounds(ctx, createDailyChallenge(ctx).challengeOn)
const settleRounds = () => {
  try {
    rounds.settleAll()
  } catch (error) {
    app.log.error(error)
  }
}
const scheduler = createPushScheduler(ctx, createWebPushSender(vapid))
const pushTick = () => {
  settleRounds()
  return scheduler.tick().then(
    (sent) => sent > 0 && app.log.info({ sent }, 'notifiche mandate'),
    (error: unknown) => app.log.error(error),
  )
}
const pushTimer = setInterval(pushTick, TICK_MS)
void pushTick()

// Le stagioni finite si salvano anche se nessuno apre il gruppo: un controllo all'avvio e poi ogni ora.
const archive = createSeasonArchive(ctx)
const archiveTick = () => {
  // Prima le partite a tempo abbandonate: contano anche loro, a zero punti.
  settleRounds()
  try {
    const closed = archive.closeAllPending()
    if (closed > 0) app.log.info({ closed }, 'stagioni salvate')
  } catch (error) {
    app.log.error(error)
  }
}
const archiveTimer = setInterval(archiveTick, ARCHIVE_MS)
archiveTick()

// In ascolto solo su questo PC: i telefoni passano da Vite (sviluppo) o da un proxy HTTPS (produzione).
const port = Number(process.env.PORT ?? 3001)
await app.listen({ port, host: process.env.HOST ?? '127.0.0.1' })
console.log(`API pronta su http://127.0.0.1:${port}`)

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    clearInterval(pushTimer)
    clearInterval(archiveTimer)
    await app.close()
    db.close()
    process.exit(0)
  })
}
