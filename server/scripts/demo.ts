/**
 * Dati di prova. Uso: npm run demo -- tua@email.it   (devi aver già fatto l'accesso)
 * La prima volta crea un gruppo con quattro amici finti e una settimana di sfide già giocate;
 * oggi ne giocano solo due. Le volte dopo fa giocare gli amici finti che mancano.
 */
import { randomInt, randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { AVATAR_COLORS, AVATAR_SHAPES } from '../../shared/avatar.ts'
import { clampAccuracy } from '../../shared/games.ts'
import { createContext } from '../context.ts'
import { openDatabase, transaction } from '../db/database.ts'
import { createClosing } from '../services/closing.ts'
import { createGameOfDay } from '../services/gameOfDay.ts'
import { addDays, dayIn, seasonOf } from '../lib/season.ts'
import type { User } from '../models/user.ts'

const GROUP_NAME = 'Gruppo di prova'
const FRIENDS = ['Vale', 'Luca', 'Giulia', 'Sam']
// .invalid non può esistere: con questi account non può entrare nessuno.
const emailOf = (name: string) => `${name.toLowerCase()}@prova.invalid`
const TIME_ZONE = 'Europe/Rome'

const db = openDatabase(process.env.DATABASE_PATH ?? join(import.meta.dirname, '..', '..', 'data', 'app.db'))
const ctx = createContext(db)
const { users, groups, results, challenges } = ctx.daos
const closeIfComplete = createClosing(ctx)
const gameOfDay = createGameOfDay(ctx)

const me = users.findByEmail((process.argv[2] ?? '').trim().toLowerCase())
if (!me) {
  console.error('Email non trovata. Entra prima nell’app, poi usa: npm run demo -- tua@email.it')
  process.exit(1)
}

/** Gioca una mossa valida a caso, se la persona non ha già giocato. Va bene per qualsiasi gioco. */
function play(groupId: string, day: string, userId: string) {
  if (results.listBetween(groupId, day, day).some((r) => r.userId === userId)) return
  const id = challenges.find(groupId, day)?.gameId
  const game = id ? ctx.games.get(id) : gameOfDay(groupId, day)
  const data = game.generate()
  const challenge = challenges.insertOrFind({
    id: randomUUID(),
    groupId,
    day,
    gameId: game.id,
    rulesVersion: game.rulesVersion,
    data,
    bestScore: game.best?.(data) ?? null,
    second: null,
    createdAt: Date.now(),
    closedAt: null,
  })
  const moves = game.sampleMoves(challenge.data)
  const move = moves[randomInt(moves.length)]
  const outcome = game.evaluate(challenge.data, move)!
  const accuracy = clampAccuracy(game.accuracy(challenge.data, outcome, move))
  results.insert({ groupId, userId, day, gameId: game.id, ...outcome, accuracy, forfeit: false, attempt: 1, move, createdAt: Date.now() })
}

function findOrCreateFriend(name: string, index: number): User {
  const existing = users.findByEmail(emailOf(name))
  if (existing) return existing
  const user: User = {
    id: randomUUID(),
    email: emailOf(name),
    avatar: { shape: AVATAR_SHAPES[index + 1], color: AVATAR_COLORS[index + 1] },
    createdAt: Date.now(),
    onboardedAt: null,
  }
  users.insert(user)
  return user
}

transaction(db, () => {
  const today = dayIn(TIME_ZONE, Date.now())
  const existing = groups.listByMember(me.id).find((g) => g.name === GROUP_NAME && g.ownerId === me.id)
  if (existing) {
    // Solo gli amici finti: nel gruppo potrebbero essere entrate anche persone vere.
    const fakeIds = FRIENDS.map((name) => users.findByEmail(emailOf(name))?.id)
    const fake = groups.listMembers(existing.id).filter((m) => fakeIds.includes(m.id))
    for (const friend of fake) play(existing.id, today, friend.id)
    closeIfComplete(existing.id, today)
    console.log(`Gli amici finti di "${GROUP_NAME}" hanno giocato la sfida di oggi.`)
    return
  }

  const friends = FRIENDS.map(findOrCreateFriend)
  const groupId = randomUUID()
  const now = Date.now()
  groups.insert({ id: groupId, name: GROUP_NAME, color: 'petrolio', timeZone: TIME_ZONE, ownerId: me.id, createdAt: now, decoration: null })
  const members = [me, ...friends]
  members.forEach((member, i) => groups.addMember(groupId, member.id, ['Io', ...FRIENDS][i], now + i))
  for (let day = seasonOf(today, 'previous').startDate; day < today; day = addDays(day, 1)) {
    for (const member of members) if (randomInt(6) > 0) play(groupId, day, member.id)
  }
  for (const friend of friends.slice(0, 2)) play(groupId, today, friend.id)
  console.log(`Creato "${GROUP_NAME}". Rilancia lo stesso comando per far giocare gli altri due amici finti.`)
})

db.close()
