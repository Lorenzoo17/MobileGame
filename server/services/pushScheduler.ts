import type { Context } from '../context.ts'
import type { PushCandidate, PushKind } from '../dao/pushDao.ts'
import type { PushMessage, PushOptions, PushSender } from '../lib/push.ts'
import { addDays, dayIn, minuteIn, startOfDay } from '../lib/season.ts'
import { createGameOfDay } from './gameOfDay.ts'

const HOUR_MS = 3_600_000
/** Il promemoria parte quando mancano tre ore alla chiusura. */
export const REMINDER_MS = 3 * HOUR_MS
/** Quanto spesso il server controlla se c'è qualcosa da mandare. */
export const TICK_MS = 60_000

/** Gli orari silenziosi possono passare la mezzanotte: 22:00–8:00. */
export function inQuietHours(minute: number, from: number, to: number) {
  return from < to ? minute >= from && minute < to : minute >= from || minute < to
}

function reminderText(left: number) {
  const hours = Math.round(left / HOUR_MS)
  if (hours >= 2) return `Mancano ${hours} ore alla chiusura: tocca a te!`
  return hours === 1 ? 'Manca un’ora alla chiusura: tocca a te!' : 'Manca meno di un’ora alla chiusura: tocca a te!'
}

/**
 * Le notifiche della sfida del giorno, per ogni persona e gruppo:
 * - "open" quando la sfida si apre, o appena finiscono gli orari silenziosi;
 * - "reminder" tre ore prima della chiusura, se non ha ancora giocato.
 * Nessuna delle due a chi ha già giocato o se la sfida è chiusa, e ognuna una volta sola.
 */
export function createPushScheduler({ daos, games, clock }: Context, send: PushSender) {
  const { push, challenges } = daos
  const gameOfDay = createGameOfDay({ daos, games })
  /** Il gioco di oggi: quello della sfida, se è già nata. */
  const nameOf = (groupId: string, day: string) => {
    const id = challenges.find(groupId, day)?.gameId
    return (id ? games.infoOf(id) : gameOfDay(groupId, day).info).name
  }
  let running = false

  function due(c: PushCandidate, now: number): { day: string; kind: PushKind; closesAt: number } | null {
    if (c.quietFrom !== null && c.quietTo !== null) {
      if (inQuietHours(minuteIn(c.timeZone ?? c.groupTimeZone, now), c.quietFrom, c.quietTo)) return null
    }
    const day = dayIn(c.groupTimeZone, now)
    const closesAt = startOfDay(addDays(day, 1), c.groupTimeZone)
    const late = now >= closesAt - REMINDER_MS
    // Vicino alla chiusura il promemoria prende il posto dell'avviso di apertura.
    const kind: PushKind | null = late && c.reminder ? 'reminder' : c.open ? 'open' : null
    if (!kind || push.wasSent(c.groupId, day, c.userId, kind)) return null
    const { played, closed } = push.dayState(c.groupId, day, c.userId)
    return played || closed ? null : { day, kind, closesAt }
  }

  function messageFor(c: PushCandidate, day: string, kind: PushKind, closesAt: number, now: number): PushMessage {
    const body = kind === 'open' ? `${nameOf(c.groupId, day)}: la sfida di oggi è aperta.` : reminderText(closesAt - now)
    return { title: c.groupName, body, url: `/gruppi/${c.groupId}`, tag: c.groupId }
  }

  /** Manda a tutti i telefoni della persona; quelli non più iscritti si dimenticano. */
  async function deliver(userId: string, message: PushMessage, options: PushOptions) {
    let sent = 0
    for (const device of push.listDevices(userId)) {
      const outcome = await send(device, message, options)
      if (outcome === 'sent') sent++
      if (outcome === 'gone') push.forgetDevice(device.endpoint)
    }
    return sent
  }

  return {
    /** Un giro di controllo. Restituisce quante notifiche sono arrivate ai servizi push. */
    async tick(now = clock()): Promise<number> {
      if (running) return 0
      running = true
      try {
        const jobs: Promise<number>[] = []
        for (const c of push.listCandidates()) {
          const job = due(c, now)
          // Si segna prima di mandare: se l'invio fallisce non si riprova, meglio una notifica in meno che due uguali.
          if (!job || !push.markSent(c.groupId, job.day, c.userId, job.kind, now)) continue
          jobs.push(
            deliver(c.userId, messageFor(c, job.day, job.kind, job.closesAt, now), {
              ttl: Math.max(60, Math.floor((job.closesAt - now) / 1000)),
              urgency: job.kind === 'reminder' ? 'high' : 'normal',
              topic: c.groupId.replaceAll('-', ''),
            }),
          )
        }
        const sent = (await Promise.all(jobs)).reduce((a, b) => a + b, 0)
        push.pruneSent(now - 7 * 24 * HOUR_MS)
        return sent
      } finally {
        running = false
      }
    },
  }
}

export type PushScheduler = ReturnType<typeof createPushScheduler>
