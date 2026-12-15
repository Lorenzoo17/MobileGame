import type { Daos } from '../dao/index.ts'
import { transaction, type Database } from '../db/database.ts'
import { AppError } from '../lib/errors.ts'
import { dayIn } from '../lib/season.ts'
import type { User } from '../models/user.ts'
import { createClosing } from './closing.ts'

/** Eliminazione dell'account. */
export function createAccountService(db: Database, daos: Daos) {
  const { groups, account } = daos
  const closeIfComplete = createClosing(daos)

  return {
    /**
     * Si conferma riscrivendo la propria email. Ogni bancone gestito passa a chi è nel gruppo da più tempo;
     * se non c'è nessun altro, il gruppo si elimina.
     */
    delete(user: User, email: string) {
      if (email !== user.email) throw new AppError(400, 'VALIDATION', 'L’email non corrisponde a quella dell’account.')
      transaction(db, () => {
        const now = Date.now()
        for (const group of groups.listByMember(user.id)) {
          const others = groups.listMembers(group.id).filter((m) => m.id !== user.id)
          if (others.length === 0) {
            groups.delete(group.id)
            continue
          }
          if (group.ownerId === user.id) groups.setOwner(group.id, others[0]!.id)
          groups.removeMember(group.id, user.id, now)
          // Se mancava solo questa persona, la sfida di oggi adesso è completa.
          closeIfComplete(group.id, dayIn(group.timeZone, now))
        }
        account.anonymize(user.id, now)
      })
    },
  }
}

export type AccountService = ReturnType<typeof createAccountService>
