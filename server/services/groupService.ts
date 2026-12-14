import { randomUUID } from 'node:crypto'
import {
  MAX_GROUP_MEMBERS,
  MAX_GROUPS_PER_USER,
  type GroupDto,
  type GroupSummaryDto,
  type InviteDto,
  type InvitePreviewDto,
} from '../../shared/api.ts'
import type { GroupColor } from '../../shared/avatar.ts'
import type { Daos } from '../dao/index.ts'
import { transaction, type Database } from '../db/database.ts'
import { AppError, forbidden, notFound } from '../lib/errors.ts'
import { dayIn } from '../lib/season.ts'
import { createCode } from '../lib/tokens.ts'
import { nameKey, type Group, type Member } from '../models/group.ts'
import { createMembership } from './membership.ts'

export const INVITE_MS = 7 * 86_400_000

type NewGroup = { name: string; color: GroupColor; timeZone: string; memberName: string }

export function createGroupService(db: Database, daos: Daos) {
  const { groups, results } = daos
  const { requireMember, requireOwner } = createMembership(daos)

  const requireRoomForGroup = (userId: string) => {
    if (groups.listByMember(userId).length >= MAX_GROUPS_PER_USER) {
      throw new AppError(409, 'TOO_MANY_GROUPS', `Puoi stare in ${MAX_GROUPS_PER_USER} gruppi al massimo.`)
    }
  }

  /** Il nome deve essere libero fra gli altri membri; cambiare solo le maiuscole del proprio va bene. */
  const requireFreeName = (members: Member[], userId: string, name: string) => {
    if (members.some((m) => m.id !== userId && nameKey(m.name) === nameKey(name))) {
      throw new AppError(409, 'NAME_TAKEN', 'In questo gruppo c’è già qualcuno con questo nome. Scegline un altro.')
    }
  }

  const renewInvite = (groupId: string): InviteDto => {
    const invite = { code: createCode(), expiresAt: Date.now() + INVITE_MS }
    groups.saveInvite({ groupId, ...invite })
    return invite
  }

  const requireInvite = (code: string): Group => {
    const invite = groups.findInviteByCode(code, Date.now())
    const group = invite && groups.findById(invite.groupId)
    if (!group) throw notFound('Questo invito non esiste o è scaduto. Chiedine uno nuovo a chi ha creato il gruppo.')
    return group
  }

  const playedOn = (groupId: string, day: string) => results.listBetween(groupId, day, day).map((r) => r.userId)

  const toDto = (group: Group, viewerId: string): GroupDto => {
    const invite = group.ownerId === viewerId ? groups.findInviteByGroup(group.id, Date.now()) : null
    return {
      id: group.id,
      name: group.name,
      color: group.color,
      ownerId: group.ownerId,
      members: groups.listMembers(group.id),
      invite: invite && { code: invite.code, expiresAt: invite.expiresAt },
    }
  }

  return {
    list(userId: string): GroupSummaryDto[] {
      return groups.listByMember(userId).map((group) => {
        const members = groups.listMembers(group.id)
        const played = new Set(playedOn(group.id, dayIn(group.timeZone, Date.now())))
        return {
          id: group.id,
          name: group.name,
          color: group.color,
          members,
          playedToday: members.filter((m) => played.has(m.id)).length,
          myTurn: !played.has(userId),
        }
      })
    },

    create(userId: string, { memberName, ...input }: NewGroup): GroupDto {
      return transaction(db, () => {
        requireRoomForGroup(userId)
        const now = Date.now()
        const group: Group = { id: randomUUID(), ...input, ownerId: userId, createdAt: now }
        groups.insert(group)
        groups.addMember(group.id, userId, memberName, now)
        renewInvite(group.id)
        return toDto(group, userId)
      })
    },

    get(groupId: string, userId: string): GroupDto {
      return toDto(requireMember(groupId, userId), userId)
    },

    delete(groupId: string, userId: string) {
      requireOwner(groupId, userId)
      groups.delete(groupId)
    },

    renewInvite(groupId: string, userId: string): InviteDto {
      requireOwner(groupId, userId)
      return renewInvite(groupId)
    },

    /** Ognuno cambia solo il proprio nome, e solo in questo gruppo. */
    rename(groupId: string, userId: string, name: string): GroupDto {
      return transaction(db, () => {
        const group = requireMember(groupId, userId)
        requireFreeName(groups.listMembers(groupId), userId, name)
        groups.renameMember(groupId, userId, name)
        return toDto(group, userId)
      })
    },

    /** Uscire dal gruppo, oppure (solo per chi l'ha creato) far uscire qualcuno. */
    removeMember(groupId: string, userId: string, memberId: string) {
      const group = memberId === userId ? requireMember(groupId, userId) : requireOwner(groupId, userId)
      if (memberId === group.ownerId) {
        throw forbidden('Chi ha creato il gruppo non può uscire, può solo eliminarlo.')
      }
      if (!groups.removeMember(groupId, memberId)) throw notFound('Questa persona non è nel gruppo.')
    },

    previewInvite(code: string, userId: string): InvitePreviewDto {
      const group = requireInvite(code)
      const members = groups.listMembers(group.id)
      return {
        groupId: group.id,
        groupName: group.name,
        color: group.color,
        ownerName: members.find((m) => m.id === group.ownerId)?.name ?? '',
        members,
        alreadyMember: members.some((m) => m.id === userId),
        full: members.length >= MAX_GROUP_MEMBERS,
      }
    },

    acceptInvite(code: string, userId: string, name: string): GroupDto {
      return transaction(db, () => {
        const group = requireInvite(code)
        const members = groups.listMembers(group.id)
        if (!members.some((m) => m.id === userId)) {
          if (members.length >= MAX_GROUP_MEMBERS) {
            throw new AppError(409, 'GROUP_FULL', `Il gruppo è al completo: ${MAX_GROUP_MEMBERS} persone.`)
          }
          requireRoomForGroup(userId)
          requireFreeName(members, userId, name)
          groups.addMember(group.id, userId, name, Date.now())
        }
        return toDto(group, userId)
      })
    },
  }
}

export type GroupService = ReturnType<typeof createGroupService>
