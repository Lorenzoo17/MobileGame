import type { Database } from '../db/database.ts'
import { createAccountDao } from './accountDao.ts'
import { createAttemptDao } from './attemptDao.ts'
import { createChallengeDao } from './challengeDao.ts'
import { createGroupDao } from './groupDao.ts'
import { createLoginCodeDao } from './loginCodeDao.ts'
import { createProfileDao } from './profileDao.ts'
import { createPushDao } from './pushDao.ts'
import { createResultDao } from './resultDao.ts'
import { createSeasonDao } from './seasonDao.ts'
import { createSessionDao } from './sessionDao.ts'
import { createSocialDao } from './socialDao.ts'
import { createUserDao } from './userDao.ts'

export const createDaos = (db: Database) => ({
  users: createUserDao(db),
  sessions: createSessionDao(db),
  loginCodes: createLoginCodeDao(db),
  groups: createGroupDao(db),
  challenges: createChallengeDao(db),
  results: createResultDao(db),
  attempts: createAttemptDao(db),
  seasons: createSeasonDao(db),
  social: createSocialDao(db),
  push: createPushDao(db),
  profile: createProfileDao(db),
  account: createAccountDao(db),
})

export type Daos = ReturnType<typeof createDaos>
