import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { buildApp } from './app.ts'
import { openDatabase } from './db/database.ts'
import { createDaos } from './dao/index.ts'
import { consoleMailer, createSmtpMailer } from './lib/mailer.ts'
import { createWebPushSender, loadVapidKeys } from './lib/push.ts'
import { createPushScheduler, TICK_MS } from './services/pushScheduler.ts'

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
})

// Le notifiche della sfida del giorno: un controllo al minuto.
const scheduler = createPushScheduler(createDaos(db), createWebPushSender(vapid))
const pushTick = () =>
  scheduler.tick().then(
    (sent) => sent > 0 && app.log.info({ sent }, 'notifiche mandate'),
    (error: unknown) => app.log.error(error),
  )
const pushTimer = setInterval(pushTick, TICK_MS)
void pushTick()

// In ascolto solo su questo PC: i telefoni passano da Vite (sviluppo) o da un proxy HTTPS (produzione).
const port = Number(process.env.PORT ?? 3001)
await app.listen({ port, host: process.env.HOST ?? '127.0.0.1' })
console.log(`API pronta su http://127.0.0.1:${port}`)

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    clearInterval(pushTimer)
    await app.close()
    db.close()
    process.exit(0)
  })
}
