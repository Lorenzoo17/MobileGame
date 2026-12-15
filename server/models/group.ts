import type { AvatarDto } from '../../shared/api.ts'
import type { DecorationId } from '../../shared/achievements.ts'
import type { GroupColor } from '../../shared/avatar.ts'

export type Group = {
  id: string
  name: string
  color: GroupColor
  timeZone: string
  ownerId: string
  createdAt: number
  /** Scelta da chi gestisce il bancone tra quelle sbloccate. */
  decoration: DecorationId | null
}

export type Invite = { groupId: string; code: string; expiresAt: number }

/** Una persona dentro un gruppo: il nome vale solo lì. Sono i soli dati che gli altri possono vedere. */
export type Member = { id: string; name: string; avatar: AvatarDto }

/** Due nomi sono uguali anche se cambiano maiuscole o modo di scrivere gli accenti. */
export const nameKey = (name: string) => name.normalize('NFKC').toLowerCase()
