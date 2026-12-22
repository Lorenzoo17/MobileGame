import { useMemo } from 'react'
import type { AvatarDto, PlayerDto } from '../../../../shared/api.ts'
import { AVATAR_COLORS, AVATAR_SHAPES } from '../../../../shared/avatar.ts'
import { useCurrentUser } from '../../auth/currentUser.ts'
import { useMaybeOpenGroup } from '../../groups/GroupLayout.tsx'

/** Chi si incontra in fiera: un amico del gruppo, o un passante senza nome. */
export type Guest = { avatar: AvatarDto; name?: string }

/** I passanti che completano la compagnia quando gli amici sono pochi. */
export const STRANGERS: Guest[] = AVATAR_SHAPES.map((shape, i) => ({
  avatar: { shape, color: AVATAR_COLORS[(i * 3 + 1) % AVATAR_COLORS.length]! },
}))
const ENOUGH = 5

/** La compagnia: gli amici del gruppo, a giro; con pochi amici arriva anche qualche passante. */
export function useGuests() {
  const me = useCurrentUser()
  const members = useMaybeOpenGroup()?.members
  return useMemo(() => {
    const friends: Guest[] = (members ?? []).filter((m: PlayerDto) => m.id !== me.id)
    const known = new Set(friends.map((f) => `${f.avatar.shape}${f.avatar.color}`))
    const extra = STRANGERS.filter((s) => !known.has(`${s.avatar.shape}${s.avatar.color}`))
    const guests = [...friends, ...extra.slice(0, Math.max(0, ENOUGH - friends.length))]
    return (n: number) => guests[n % guests.length]!
  }, [members, me.id])
}
