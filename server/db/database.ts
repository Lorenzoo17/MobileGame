import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

export type Database = DatabaseSync

const MIGRATIONS_DIR = join(import.meta.dirname, 'migrations')

export function openDatabase(path: string): Database {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;')
  migrate(db)
  return db
}

/** Applica in ordine i file SQL non ancora eseguiti. Il numero di versione sta in user_version. */
function migrate(db: Database) {
  const { user_version: current } = db.prepare('PRAGMA user_version').get() as { user_version: number }
  for (const file of readdirSync(MIGRATIONS_DIR).filter((f) => f.endsWith('.sql')).sort()) {
    const version = Number.parseInt(file, 10)
    if (version <= current) continue
    const sql = readFileSync(join(MIGRATIONS_DIR, file), 'utf8')
    transaction(db, () => db.exec(`${sql}\nPRAGMA user_version = ${version};`))
  }
}

/** Tutto o niente. IMMEDIATE prende subito il blocco in scrittura, così i controlli letti dentro restano veri. */
export function transaction<T>(db: Database, work: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
