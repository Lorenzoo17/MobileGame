import type { Daos } from '../dao/index.ts'
import { forbidden, notFound } from '../lib/errors.ts'
import type { Group } from '../models/group.ts'

/** Controlli di accesso al gruppo, comuni a tutti i servizi. */
export function createMembership({ groups }: Pick<Daos, 'groups'>) {
  /** A chi non è nel gruppo rispondiamo "non esiste", per non rivelare che c'è. */
  const requireMember = (groupId: string, userId: string): Group => {
    const group = groups.findForMember(groupId, userId)
    if (!group) throw notFound('Gruppo non trovato.')
    return group
  }

  const requireOwner = (groupId: string, userId: string): Group => {
    const group = requireMember(groupId, userId)
    if (group.ownerId !== userId) throw forbidden('Può farlo solo chi ha creato il gruppo.')
    return group
  }

  return { requireMember, requireOwner }
}
