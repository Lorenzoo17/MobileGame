import { createDaos, type Daos } from './dao/index.ts'
import type { Database } from './db/database.ts'
import { createGameRegistry, type GameRegistry } from './games/registry.ts'

/** L'ora attuale in millisecondi. Di solito Date.now; nei test si sposta a piacere. */
export type Clock = () => number

/** Quello che serve ai servizi: database, giochi pronti e orologio. Si sceglie una volta, all'avvio. */
export type Context = { db: Database; daos: Daos; games: GameRegistry; clock: Clock }

export type ContextOptions = { games?: GameRegistry; clock?: Clock }

export const createContext = (db: Database, { games = createGameRegistry(), clock = Date.now }: ContextOptions = {}): Context => ({
  db,
  daos: createDaos(db),
  games,
  clock,
})
