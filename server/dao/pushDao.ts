import type { GroupColor } from '../../shared/avatar.ts'
import type { Database } from '../db/database.ts'
import type { PushDevice } from '../lib/push.ts'

/** Oltre questo numero di telefoni per persona, i più vecchi si dimenticano. */
const MAX_DEVICES = 10

export type PushKind = 'open' | 'reminder'

export type GroupNotifications = { id: string; name: string; color: GroupColor; open: boolean; reminder: boolean }

/** Una persona da avvisare per un gruppo: ha almeno un telefono iscritto e qualche notifica accesa. */
export type PushCandidate = {
  groupId: string
  groupName: string
  groupTimeZone: string
  userId: string
  /** Il fuso del telefono, per gli orari silenziosi. */
  timeZone: string | null
  quietFrom: number | null
  quietTo: number | null
  open: boolean
  reminder: boolean
}

type CandidateRow = {
  group_id: string
  group_name: string
  group_time_zone: string
  user_id: string
  time_zone: string | null
  quiet_from: number | null
  quiet_to: number | null
  notify_open: number
  notify_reminder: number
}

export function createPushDao(db: Database) {
  const saveDevice = db.prepare(
    `INSERT INTO push_devices (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (endpoint) DO UPDATE
     SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = excluded.created_at`,
  )
  const trimDevices = db.prepare(
    `DELETE FROM push_devices WHERE user_id = ?1 AND endpoint NOT IN
     (SELECT endpoint FROM push_devices WHERE user_id = ?1 ORDER BY created_at DESC LIMIT ${MAX_DEVICES})`,
  )
  const removeDevice = db.prepare('DELETE FROM push_devices WHERE endpoint = ? AND user_id = ?')
  const forgetDevice = db.prepare('DELETE FROM push_devices WHERE endpoint = ?')
  const devices = db.prepare('SELECT endpoint, p256dh, auth FROM push_devices WHERE user_id = ?')
  const setTimeZone = db.prepare('UPDATE users SET time_zone = ? WHERE id = ?')
  const quiet = db.prepare('SELECT quiet_from, quiet_to FROM users WHERE id = ?')
  const setQuiet = db.prepare('UPDATE users SET quiet_from = ?, quiet_to = ? WHERE id = ?')
  const groups = db.prepare(
    `SELECT g.id, g.name, g.color, m.notify_open, m.notify_reminder
     FROM group_members m JOIN groups g ON g.id = m.group_id
     WHERE m.user_id = ? AND m.left_at IS NULL ORDER BY m.joined_at`,
  )
  const setGroup = db.prepare(
    `UPDATE group_members SET notify_open = coalesce(?, notify_open), notify_reminder = coalesce(?, notify_reminder)
     WHERE group_id = ? AND user_id = ? AND left_at IS NULL`,
  )
  const candidates = db.prepare(
    `SELECT m.group_id, g.name AS group_name, g.time_zone AS group_time_zone, m.user_id,
            u.time_zone, u.quiet_from, u.quiet_to, m.notify_open, m.notify_reminder
     FROM group_members m JOIN groups g ON g.id = m.group_id JOIN users u ON u.id = m.user_id
     WHERE m.left_at IS NULL AND (m.notify_open = 1 OR m.notify_reminder = 1)
       AND EXISTS (SELECT 1 FROM push_devices d WHERE d.user_id = m.user_id)`,
  )
  const dayState = db.prepare(
    `SELECT EXISTS (SELECT 1 FROM results WHERE group_id = :g AND day = :d AND user_id = :u) AS played,
            EXISTS (SELECT 1 FROM challenges WHERE group_id = :g AND day = :d AND closed_at IS NOT NULL) AS closed`,
  )
  const markSent = db.prepare(
    'INSERT INTO push_sent (group_id, day, user_id, kind, sent_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING',
  )
  const wasSent = db.prepare('SELECT 1 FROM push_sent WHERE group_id = ? AND day = ? AND user_id = ? AND kind = ?')
  const prune = db.prepare('DELETE FROM push_sent WHERE sent_at < ?')

  return {
    saveDevice(userId: string, device: PushDevice, now: number) {
      saveDevice.run(device.endpoint, userId, device.p256dh, device.auth, now)
      trimDevices.run(userId)
    },
    /** Solo il proprietario può togliere un suo telefono. */
    removeDevice(userId: string, endpoint: string) {
      removeDevice.run(endpoint, userId)
    },
    /** Il servizio push dice che il telefono non è più iscritto. */
    forgetDevice(endpoint: string) {
      forgetDevice.run(endpoint)
    },
    listDevices(userId: string): PushDevice[] {
      return devices.all(userId) as PushDevice[]
    },
    setTimeZone(userId: string, timeZone: string) {
      setTimeZone.run(timeZone, userId)
    },
    findQuiet(userId: string): { from: number; to: number } | null {
      const row = quiet.get(userId) as { quiet_from: number | null; quiet_to: number | null } | undefined
      return row && row.quiet_from !== null && row.quiet_to !== null ? { from: row.quiet_from, to: row.quiet_to } : null
    },
    setQuiet(userId: string, hours: { from: number; to: number } | null) {
      setQuiet.run(hours?.from ?? null, hours?.to ?? null, userId)
    },
    listGroups(userId: string): GroupNotifications[] {
      type Row = { id: string; name: string; color: GroupColor; notify_open: number; notify_reminder: number }
      return (groups.all(userId) as Row[]).map((r) => ({
        id: r.id, name: r.name, color: r.color, open: r.notify_open === 1, reminder: r.notify_reminder === 1,
      }))
    },
    /** false se la persona non è nel gruppo. */
    setGroup(groupId: string, userId: string, change: { open?: boolean; reminder?: boolean }): boolean {
      const flag = (value?: boolean) => (value === undefined ? null : value ? 1 : 0)
      return setGroup.run(flag(change.open), flag(change.reminder), groupId, userId).changes === 1
    },
    listCandidates(): PushCandidate[] {
      return (candidates.all() as CandidateRow[]).map((r) => ({
        groupId: r.group_id,
        groupName: r.group_name,
        groupTimeZone: r.group_time_zone,
        userId: r.user_id,
        timeZone: r.time_zone,
        quietFrom: r.quiet_from,
        quietTo: r.quiet_to,
        open: r.notify_open === 1,
        reminder: r.notify_reminder === 1,
      }))
    },
    dayState(groupId: string, day: string, userId: string): { played: boolean; closed: boolean } {
      const row = dayState.get({ g: groupId, d: day, u: userId }) as { played: number; closed: number }
      return { played: row.played === 1, closed: row.closed === 1 }
    },
    wasSent(groupId: string, day: string, userId: string, kind: PushKind) {
      return wasSent.get(groupId, day, userId, kind) !== undefined
    },
    /** false se era già stata mandata: così due giri sovrapposti non la mandano due volte. */
    markSent(groupId: string, day: string, userId: string, kind: PushKind, now: number): boolean {
      return markSent.run(groupId, day, userId, kind, now).changes === 1
    },
    pruneSent(before: number) {
      prune.run(before)
    },
  }
}
