import { randomUUID } from 'node:crypto'
import {
  MAX_GROUP_MEMBERS,
  MAX_GROUPS_PER_USER,
  type GroupDto,
  type GroupSummaryDto,
  type InviteDto,
  type InvitePreviewDto,
  type StallGoalsDto,
} from '../../shared/api.ts'
import { DECORATIONS, progressOf, type DecorationId } from '../../shared/achievements.ts'
import type { GroupColor } from '../../shared/avatar.ts'
import type { Context } from '../context.ts'
import { transaction } from '../db/database.ts'
import { AppError, forbidden, notFound } from '../lib/errors.ts'
import { dayIn } from '../lib/season.ts'
import { createCode } from '../lib/tokens.ts'
import { nameKey, type Group, type Member } from '../models/group.ts'
import { createClosing, createReopening } from './closing.ts'
import { createGameOfDay } from './gameOfDay.ts'
import { monthOf } from './leaderboard.ts'
import { createMembership } from './membership.ts'

export const INVITE_MS = 7 * 86_400_000

type NewGroup = { name: string; color: GroupColor; timeZone: string; memberName: string }

export function createGroupService(ctx: Context) {
  const { db, daos, games, clock } = ctx
  const { groups, results, challenges } = daos
  const { requireMember, requireOwner } = createMembership(daos)
  const closeIfComplete = createClosing(ctx)
  const reopenIfMissing = createReopening(ctx)
  const gameOfDay = createGameOfDay(ctx)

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
    const invite = { code: createCode(), expiresAt: clock() + INVITE_MS }
    groups.saveInvite({ groupId, ...invite })
    return invite
  }

  /** Un invito valido, e chi è stato bloccato non entra nemmeno con uno ricevuto prima del blocco. */
  const requireInvite = (code: string, userId: string): Group => {
    const invite = groups.findInviteByCode(code, clock())
    const group = invite && groups.findById(invite.groupId)
    if (!group) throw notFound('Questo invito non esiste o è scaduto. Chiedine uno nuovo a chi gestisce il bancone.')
    if (groups.findMembership(group.id, userId)?.blocked) {
      throw new AppError(403, 'BLOCKED', 'Non puoi rientrare in questo gruppo.')
    }
    return group
  }

  const playedOn = (groupId: string, day: string) => results.listScores(groupId, day, day).map((r) => r.userId)

  const toDto = (group: Group, viewerId: string): GroupDto => {
    const isOwner = group.ownerId === viewerId
    const invite = isOwner ? groups.findInviteByGroup(group.id, clock()) : null
    return {
      id: group.id,
      name: group.name,
      color: group.color,
      decoration: group.decoration,
      ownerId: group.ownerId,
      members: groups.listMembers(group.id),
      invite: invite && { code: invite.code, expiresAt: invite.expiresAt },
      blocked: isOwner ? groups.listBlocked(group.id) : [],
    }
  }

  return {
    list(userId: string): GroupSummaryDto[] {
      return groups.listByMember(userId).map((group) => {
        const members = groups.listMembers(group.id)
        const today = dayIn(group.timeZone, clock())
        const played = new Set(playedOn(group.id, today))
        // Chiusa solo se l'hanno giocata tutti quelli che ci sono adesso: chi è appena entrato gioca anche lui.
        const challenge = challenges.find(group.id, today)
        const closed = challenge?.closedAt != null && members.every((m) => played.has(m.id))
        const { points, position } = monthOf(group, userId, today, results, groups)
        return {
          id: group.id,
          name: group.name,
          color: group.color,
          decoration: group.decoration,
          members,
          playedToday: members.filter((m) => played.has(m.id)).length,
          myTurn: !played.has(userId) && !closed,
          gameName: (challenge ? games.infoOf(challenge.gameId) : gameOfDay(group.id, today).info).name,
          points,
          position,
        }
      })
    },

    create(userId: string, { memberName, ...input }: NewGroup): GroupDto {
      return transaction(db, () => {
        requireRoomForGroup(userId)
        const now = clock()
        const group: Group = { id: randomUUID(), ...input, ownerId: userId, createdAt: now, decoration: null }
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

    /** Nome e colore del bancone: li cambia chi lo gestisce, e cambiano per tutti. */
    update(groupId: string, userId: string, input: { name?: string; color?: GroupColor }): GroupDto {
      const group = requireOwner(groupId, userId)
      const updated = { ...group, ...input }
      groups.update(groupId, updated.name, updated.color)
      return toDto(updated, userId)
    },

    /** I traguardi di squadra: li vede chiunque sia nel gruppo. */
    goals(groupId: string, userId: string): StallGoalsDto {
      requireMember(groupId, userId)
      return { stats: groups.findStats(groupId) }
    },

    /** La decorazione la sceglie chi gestisce il bancone, e solo tra quelle già sbloccate. */
    setDecoration(groupId: string, userId: string, decoration: DecorationId | null): GroupDto {
      const group = requireOwner(groupId, userId)
      const goal = DECORATIONS.find((d) => d.id === decoration)
      if (goal && !progressOf(groups.findStats(groupId), goal).done) {
        throw forbidden('Questa decorazione non è ancora sbloccata.')
      }
      groups.setDecoration(groupId, decoration)
      return toDto({ ...group, decoration }, userId)
    },

    /** Passa il bancone a un altro membro: da lì è lui a invitare, togliere e bloccare. */
    transferOwnership(groupId: string, userId: string, newOwnerId: string): GroupDto {
      return transaction(db, () => {
        const group = requireOwner(groupId, userId)
        if (newOwnerId === userId) throw new AppError(400, 'VALIDATION', 'Il bancone è già tuo.')
        if (!groups.listMembers(groupId).some((m) => m.id === newOwnerId)) throw notFound('Questa persona non è nel gruppo.')
        groups.setOwner(groupId, newOwnerId)
        return toDto({ ...group, ownerId: newOwnerId }, userId)
      })
    },

    /** Chi è stato sbloccato può rientrare con un invito. */
    unblock(groupId: string, userId: string, blockedId: string): GroupDto {
      const group = requireOwner(groupId, userId)
      if (!groups.unblock(groupId, blockedId)) throw notFound('Questa persona non è bloccata.')
      return toDto(group, userId)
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

    /**
     * Uscire dal gruppo, oppure (solo per chi gestisce il bancone) far uscire qualcuno.
     * Chi esce può rientrare con un invito; chi viene bloccato no. Le sue partite restano nello storico.
     */
    removeMember(groupId: string, userId: string, memberId: string, block = false) {
      transaction(db, () => {
        const group = memberId === userId && !block ? requireMember(groupId, userId) : requireOwner(groupId, userId)
        if (memberId === group.ownerId) {
          throw forbidden('Chi gestisce il bancone non può uscire: prima passalo a qualcun altro, oppure elimina il gruppo.')
        }
        if (!groups.removeMember(groupId, memberId, clock(), block)) throw notFound('Questa persona non è nel gruppo.')
        // Se mancava solo chi è uscito, la sfida di oggi adesso è completa.
        closeIfComplete(groupId, dayIn(group.timeZone, clock()))
      })
    },

    previewInvite(code: string, userId: string): InvitePreviewDto {
      const group = requireInvite(code, userId)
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
        const group = requireInvite(code, userId)
        const members = groups.listMembers(group.id)
        if (!members.some((m) => m.id === userId)) {
          if (members.length >= MAX_GROUP_MEMBERS) {
            throw new AppError(409, 'GROUP_FULL', `Il gruppo è al completo: ${MAX_GROUP_MEMBERS} persone.`)
          }
          requireRoomForGroup(userId)
          requireFreeName(members, userId, name)
          groups.addMember(group.id, userId, name, clock())
          // Se oggi avevano già giocato tutti, la sfida si riapre: chi entra la gioca subito.
          reopenIfMissing(group.id, dayIn(group.timeZone, clock()))
        }
        return toDto(group, userId)
      })
    },
  }
}

export type GroupService = ReturnType<typeof createGroupService>
