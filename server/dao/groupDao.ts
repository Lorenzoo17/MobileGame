import { isDecorationId, type DecorationId, type StallStats } from '../../shared/achievements.ts'
import type { GroupColor } from '../../shared/avatar.ts'
import type { Database } from '../db/database.ts'
import { nameKey, type Group, type Invite, type Member } from '../models/group.ts'
import { rowToAvatar, type AvatarRow } from './userDao.ts'

type GroupRow = {
  id: string
  name: string
  color: string
  time_zone: string
  owner_id: string
  created_at: number
  decoration: string | null
}

const rowToGroup = (row: GroupRow): Group => ({
  id: row.id,
  name: row.name,
  color: row.color as GroupColor,
  timeZone: row.time_zone,
  ownerId: row.owner_id,
  createdAt: row.created_at,
  // Una decorazione tolta dal codice non rompe il gruppo: semplicemente non si vede.
  decoration: isDecorationId(row.decoration) ? row.decoration : null,
})

type MemberRow = AvatarRow & { id: string; name: string }
const rowToMember = (row: MemberRow): Member => ({ id: row.id, name: row.name, avatar: rowToAvatar(row) })

type InviteRow = { group_id: string; code: string; expires_at: number }
const rowToInvite = (row: InviteRow): Invite => ({ groupId: row.group_id, code: row.code, expiresAt: row.expires_at })

export function createGroupDao(db: Database) {
  const insert = db.prepare(
    'INSERT INTO groups (id, name, color, time_zone, owner_id, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
  const remove = db.prepare('DELETE FROM groups WHERE id = ?')
  const update = db.prepare('UPDATE groups SET name = ?, color = ? WHERE id = ?')
  const setOwner = db.prepare('UPDATE groups SET owner_id = ? WHERE id = ?')
  const setDecoration = db.prepare('UPDATE groups SET decoration = ? WHERE id = ?')
  // I numeri dei traguardi di squadra, tutti dal database in una volta.
  const stats = db.prepare(
    `SELECT
       (SELECT count(*) FROM (SELECT 1 FROM results WHERE group_id = :g GROUP BY day HAVING count(*) >= 2)) AS together,
       (SELECT count(*) FROM challenges c WHERE c.group_id = :g AND c.closed_at IS NOT NULL
          AND (SELECT count(*) FROM results r WHERE r.group_id = c.group_id AND r.day = c.day) >= 2) AS full,
       (SELECT count(*) FROM results r JOIN challenges c ON c.group_id = r.group_id AND c.day = r.day
          WHERE r.group_id = :g AND c.best_score > 0 AND r.score >= c.best_score) AS perfect,
       (SELECT count(*) FROM season_summaries WHERE group_id = :g) AS seasons,
       (SELECT count(*) FROM results WHERE group_id = :g) AS plays`,
  )
  const blocked = db.prepare(
    `SELECT u.id, m.name, u.avatar_shape, u.avatar_color
     FROM group_members m JOIN users u ON u.id = m.user_id
     WHERE m.group_id = ? AND m.blocked = 1 ORDER BY m.left_at DESC`,
  )
  const unblock = db.prepare('UPDATE group_members SET blocked = 0 WHERE group_id = ? AND user_id = ? AND blocked = 1')
  const byId = db.prepare('SELECT * FROM groups WHERE id = ?')
  const all = db.prepare('SELECT * FROM groups')
  const byMember = db.prepare(
    `SELECT g.* FROM groups g JOIN group_members m ON m.group_id = g.id
     WHERE m.user_id = ? AND m.left_at IS NULL ORDER BY m.joined_at`,
  )
  const forMember = db.prepare(
    `SELECT g.* FROM groups g JOIN group_members m ON m.group_id = g.id
     WHERE g.id = ? AND m.user_id = ? AND m.left_at IS NULL`,
  )
  const members = db.prepare(
    `SELECT u.id, m.name, u.avatar_shape, u.avatar_color
     FROM group_members m JOIN users u ON u.id = m.user_id
     WHERE m.group_id = ? AND m.left_at IS NULL ORDER BY m.joined_at, m.name_key`,
  )
  const everyone = db.prepare(
    `SELECT u.id, m.name, u.avatar_shape, u.avatar_color
     FROM group_members m JOIN users u ON u.id = m.user_id WHERE m.group_id = ?`,
  )
  const membership = db.prepare('SELECT left_at, blocked FROM group_members WHERE group_id = ? AND user_id = ?')
  // Chi era uscito rientra nella sua vecchia riga: lo storico resta suo.
  const addMember = db.prepare(
    `INSERT INTO group_members (group_id, user_id, name, name_key, joined_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (group_id, user_id) DO UPDATE
     SET name = excluded.name, name_key = excluded.name_key, joined_at = excluded.joined_at, left_at = NULL`,
  )
  const renameMember = db.prepare(
    'UPDATE group_members SET name = ?, name_key = ? WHERE group_id = ? AND user_id = ? AND left_at IS NULL',
  )
  const lastName = db.prepare('SELECT name FROM group_members WHERE user_id = ? ORDER BY joined_at DESC LIMIT 1')
  const removeMember = db.prepare(
    'UPDATE group_members SET left_at = ?, blocked = ? WHERE group_id = ? AND user_id = ? AND left_at IS NULL',
  )

  const saveInvite = db.prepare(
    `INSERT INTO invites (group_id, code, expires_at) VALUES (?, ?, ?)
     ON CONFLICT (group_id) DO UPDATE SET code = excluded.code, expires_at = excluded.expires_at`,
  )
  const inviteByGroup = db.prepare('SELECT * FROM invites WHERE group_id = ? AND expires_at > ?')
  const inviteByCode = db.prepare('SELECT * FROM invites WHERE code = ? AND expires_at > ?')

  return {
    insert(group: Group) {
      insert.run(group.id, group.name, group.color, group.timeZone, group.ownerId, group.createdAt)
    },
    delete(groupId: string) {
      remove.run(groupId)
    },
    update(groupId: string, name: string, color: GroupColor) {
      update.run(name, color, groupId)
    },
    setDecoration(groupId: string, decoration: DecorationId | null) {
      setDecoration.run(decoration, groupId)
    },
    findStats(groupId: string): StallStats {
      const { together, full, perfect, seasons, plays } = stats.get({ g: groupId }) as StallStats
      return { together, full, perfect, seasons, plays }
    },
    setOwner(groupId: string, userId: string) {
      setOwner.run(userId, groupId)
    },
    listBlocked(groupId: string): Member[] {
      return (blocked.all(groupId) as MemberRow[]).map(rowToMember)
    },
    unblock(groupId: string, userId: string): boolean {
      return unblock.run(groupId, userId).changes === 1
    },
    listAll(): Group[] {
      return (all.all() as GroupRow[]).map(rowToGroup)
    },
    findById(groupId: string): Group | null {
      const row = byId.get(groupId) as GroupRow | undefined
      return row ? rowToGroup(row) : null
    },
    listByMember(userId: string): Group[] {
      return (byMember.all(userId) as GroupRow[]).map(rowToGroup)
    },
    /** Il gruppo, ma solo se la persona ne fa parte. */
    findForMember(groupId: string, userId: string): Group | null {
      const row = forMember.get(groupId, userId) as GroupRow | undefined
      return row ? rowToGroup(row) : null
    },
    /** Chi è nel gruppo adesso. */
    listMembers(groupId: string): Member[] {
      return (members.all(groupId) as MemberRow[]).map(rowToMember)
    },
    /** Anche chi è uscito, con l'ultimo nome che aveva: serve allo storico. */
    listEveryone(groupId: string): Member[] {
      return (everyone.all(groupId) as MemberRow[]).map(rowToMember)
    },
    findMembership(groupId: string, userId: string): { active: boolean; blocked: boolean } | null {
      const row = membership.get(groupId, userId) as { left_at: number | null; blocked: number } | undefined
      return row ? { active: row.left_at === null, blocked: row.blocked === 1 } : null
    },
    addMember(groupId: string, userId: string, name: string, now: number) {
      addMember.run(groupId, userId, name, nameKey(name), now)
    },
    renameMember(groupId: string, userId: string, name: string) {
      renameMember.run(name, nameKey(name), groupId, userId)
    },
    /** Il nome nel gruppo in cui la persona è entrata per ultima. */
    findLastName(userId: string): string | null {
      return (lastName.get(userId) as { name: string } | undefined)?.name ?? null
    },
    /** Esce dal gruppo ma resta nello storico. Con block non potrà rientrare. */
    removeMember(groupId: string, userId: string, now: number, block = false): boolean {
      return removeMember.run(now, block ? 1 : 0, groupId, userId).changes === 1
    },
    saveInvite(invite: Invite) {
      saveInvite.run(invite.groupId, invite.code, invite.expiresAt)
    },
    findInviteByGroup(groupId: string, now: number): Invite | null {
      const row = inviteByGroup.get(groupId, now) as InviteRow | undefined
      return row ? rowToInvite(row) : null
    },
    findInviteByCode(code: string, now: number): Invite | null {
      const row = inviteByCode.get(code, now) as InviteRow | undefined
      return row ? rowToInvite(row) : null
    },
  }
}
