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
}

const rowToGroup = (row: GroupRow): Group => ({
  id: row.id,
  name: row.name,
  color: row.color as GroupColor,
  timeZone: row.time_zone,
  ownerId: row.owner_id,
  createdAt: row.created_at,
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
  const byId = db.prepare('SELECT * FROM groups WHERE id = ?')
  const byMember = db.prepare(
    `SELECT g.* FROM groups g JOIN group_members m ON m.group_id = g.id
     WHERE m.user_id = ? ORDER BY m.joined_at`,
  )
  const forMember = db.prepare(
    `SELECT g.* FROM groups g JOIN group_members m ON m.group_id = g.id
     WHERE g.id = ? AND m.user_id = ?`,
  )
  const members = db.prepare(
    `SELECT u.id, m.name, u.avatar_shape, u.avatar_color
     FROM group_members m JOIN users u ON u.id = m.user_id
     WHERE m.group_id = ? ORDER BY m.joined_at, m.name_key`,
  )
  const addMember = db.prepare(
    'INSERT INTO group_members (group_id, user_id, name, name_key, joined_at) VALUES (?, ?, ?, ?, ?)',
  )
  const renameMember = db.prepare('UPDATE group_members SET name = ?, name_key = ? WHERE group_id = ? AND user_id = ?')
  const lastName = db.prepare('SELECT name FROM group_members WHERE user_id = ? ORDER BY joined_at DESC LIMIT 1')
  const removeMember = db.prepare('DELETE FROM group_members WHERE group_id = ? AND user_id = ?')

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
    listMembers(groupId: string): Member[] {
      return (members.all(groupId) as MemberRow[]).map(rowToMember)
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
    removeMember(groupId: string, userId: string): boolean {
      return removeMember.run(groupId, userId).changes === 1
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
