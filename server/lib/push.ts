import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { generateRequestDetails, generateVAPIDKeys } from 'web-push'
import { isPushService } from '../../shared/api.ts'

export type PushDevice = { endpoint: string; p256dh: string; auth: string }
/** Quello che il service worker mostra. url è sempre un percorso della nostra app. */
export type PushMessage = { title: string; body: string; url: string; tag: string }
export type PushOptions = {
  /** Per quanti secondi il servizio push può tenerla, se il telefono è spento. */
  ttl: number
  urgency: 'normal' | 'high'
  /** Una notifica non ancora consegnata con lo stesso topic viene sostituita. */
  topic: string
}
/** gone: il telefono non è più iscritto e va dimenticato. */
export type PushSender = (device: PushDevice, message: PushMessage, options: PushOptions) => Promise<'sent' | 'gone' | 'failed'>

export type VapidKeys = { publicKey: string; privateKey: string; subject: string }

/**
 * Le chiavi VAPID firmano le notifiche: dicono ai servizi push che arrivano da noi.
 * Si leggono da .env; altrimenti si creano una volta e si salvano accanto al database, leggibili solo dal server.
 */
export function loadVapidKeys(dataDir: string, env = process.env): VapidKeys {
  const subject = env.VAPID_SUBJECT ?? 'mailto:admin@localhost'
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY) {
    return { publicKey: env.VAPID_PUBLIC_KEY, privateKey: env.VAPID_PRIVATE_KEY, subject }
  }
  const file = join(dataDir, 'vapid.json')
  if (!existsSync(file)) {
    writeFileSync(file, JSON.stringify(generateVAPIDKeys()), { mode: 0o600, flag: 'wx' })
    chmodSync(file, 0o600)
  }
  const { publicKey, privateKey } = JSON.parse(readFileSync(file, 'utf8')) as { publicKey: string; privateKey: string }
  return { publicKey, privateKey, subject }
}

export function createWebPushSender(vapid: VapidKeys, timeoutMs = 10_000): PushSender {
  return async (device, message, options) => {
    // Già controllato all'iscrizione; lo ricontrolliamo perché è l'unico punto da cui partono richieste verso fuori.
    if (!isPushService(device.endpoint)) return 'gone'
    const { headers, body, endpoint } = generateRequestDetails(
      { endpoint: device.endpoint, keys: { p256dh: device.p256dh, auth: device.auth } },
      JSON.stringify(message),
      { vapidDetails: vapid, TTL: options.ttl, urgency: options.urgency, topic: options.topic, contentEncoding: 'aes128gcm' },
    )
    // La lunghezza la calcola fetch.
    const sendHeaders = Object.fromEntries(
      Object.entries(headers).filter(([name]) => name.toLowerCase() !== 'content-length').map(([name, value]) => [name, String(value)]),
    )
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: sendHeaders,
        body,
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
      })
      await response.body?.cancel()
      if (response.status === 404 || response.status === 410) return 'gone'
      return response.ok ? 'sent' : 'failed'
    } catch {
      return 'failed'
    }
  }
}
