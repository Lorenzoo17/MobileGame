import type { GroupNotificationsInput, NotificationSettingsDto, PushDeviceInput, QuietHours } from '../../shared/api.ts'
import type { Context } from '../context.ts'
import { notFound } from '../lib/errors.ts'

/** Telefoni iscritti, orari silenziosi e preferenze per gruppo. */
export function createNotificationService({ daos: { push }, clock }: Context, publicKey: string | null) {

  const settings = (userId: string): NotificationSettingsDto => ({
    publicKey,
    quiet: push.findQuiet(userId),
    groups: push.listGroups(userId),
  })

  return {
    settings,
    setQuiet(userId: string, quiet: QuietHours | null) {
      push.setQuiet(userId, quiet)
      return settings(userId)
    },
    setGroup(userId: string, groupId: string, change: GroupNotificationsInput) {
      if (!push.setGroup(groupId, userId, change)) throw notFound('Gruppo non trovato.')
      return settings(userId)
    },
    addDevice(userId: string, { endpoint, keys, timeZone }: PushDeviceInput) {
      if (!publicKey) throw notFound('Le notifiche non sono attive su questo server.')
      push.saveDevice(userId, { endpoint, p256dh: keys.p256dh, auth: keys.auth }, clock())
      push.setTimeZone(userId, timeZone)
    },
    removeDevice(userId: string, endpoint: string) {
      push.removeDevice(userId, endpoint)
    },
  }
}

export type NotificationService = ReturnType<typeof createNotificationService>
