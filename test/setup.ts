import assert from 'node:assert/strict'
import { buildApp } from '../server/app.ts'
import { createContext } from '../server/context.ts'
import { openDatabase } from '../server/db/database.ts'
import { createGameRegistry } from '../server/games/registry.ts'
import type { AnyGame } from '../server/games/types.ts'
import type { GroupDto, MeDto, TodayDto } from '../shared/api.ts'
import { testGame } from './testGame.ts'

const ORIGIN = 'http://localhost'
const DAY_MS = 86_400_000

type Options = {
  /** I giochi pronti. Di base solo il gioco di prova, che non dipende da nessun gioco vero. */
  games?: readonly AnyGame[]
  /** Quale gioco esce in un giorno (il suo id). Di base il primo della lista, tutti i giorni; null = a caso, come nell'app. */
  schedule?: ((day: string) => string) | null
  /** Quando comincia il test, con il fuso: '2026-03-10T12:00:00+01:00'. Di base adesso. */
  at?: string
}

const parse = (iso: string) => {
  const time = Date.parse(iso)
  if (Number.isNaN(time)) throw new Error(`Data non valida: ${iso}`)
  return time
}

/** Server in memoria e telefoni finti, per provare le API come le usa l'app; gioco e data si scelgono. */
export async function setup({ games = [testGame], schedule, at }: Options = {}) {
  const db = openDatabase(':memory:')
  let time = at ? parse(at) : Date.now()
  /**
   * L'orologio del server: si sposta a piacere, e il server ci crede. Fra una lettura e l'altra passa un
   * millesimo di secondo, come nella realtà: così chi entra dopo nel gruppo resta dopo.
   */
  const clock = {
    now: () => time++,
    set: (iso: string) => void (time = parse(iso)),
    addDays: (days: number) => void (time += days * DAY_MS),
    /** Fa passare qualche secondo: per i giochi a tempo. */
    advance: (ms: number) => void (time += ms),
  }
  const registry = createGameRegistry(games, schedule === undefined ? () => games[0]!.id : (schedule ?? undefined))
  /** Lo stesso contesto del server: per chiamare a mano un servizio (archivio, notifiche…). */
  const ctx = createContext(db, { games: registry, clock: clock.now })

  /** Le email "arrivate": l'ultimo codice per ogni indirizzo. */
  const inbox = new Map<string, string>()
  const mailer = { sendLoginCode: async (email: string, code: string) => void inbox.set(email, code) }
  const app = await buildApp({ db, mailer, vapidPublicKey: 'chiave-di-prova', games: registry, clock: clock.now })
  let lastIp = 0

  /** Un telefono: ricorda i cookie come farebbe un browser. Ognuno ha il suo IP, così i limiti non si sommano. */
  const phone = () => {
    const cookies = new Map<string, string>()
    const remoteAddress = `10.0.0.${++lastIp}`
    const call = async (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, body?: object, origin = ORIGIN) => {
      const response = await app.inject({
        method,
        url: `/api${url}`,
        remoteAddress,
        cookies: Object.fromEntries(cookies),
        headers: origin ? { origin, host: 'localhost' } : { host: 'localhost' },
        ...(body && { payload: body }),
      })
      for (const c of response.cookies) {
        if (c.value) cookies.set(c.name, c.value)
        else cookies.delete(c.name)
      }
      return { status: response.statusCode, body: response.body ? response.json() : null, raw: response }
    }
    const requestCode = (email: string) => call('POST', '/session/code', { email })
    const login = (email: string, code: string) => call('POST', '/session', { email, code })
    return { call, cookies, requestCode, login }
  }
  const user = async (name: string) => {
    const p = phone()
    const email = `${name}@test.it`
    assert.equal((await p.requestCode(email)).status, 204)
    const res = await p.login(email, inbox.get(email)!)
    assert.equal(res.status, 200)
    const join = (code: string, as = name) => p.call('POST', `/invites/${code}/accept`, { name: as })
    return { ...p, name, email, join, me: res.body as MeDto }
  }
  type Player = Awaited<ReturnType<typeof user>>

  const newGroup = async (owner: Player, name = 'Calcetto') => {
    const res = await owner.call('POST', '/groups', { name, color: 'viola', timeZone: 'Europe/Rome', memberName: owner.name })
    assert.equal(res.status, 201)
    return res.body as GroupDto
  }

  /** La giornata di oggi del gruppo, vista da questa persona. */
  const todayIn = async (p: Player, groupId: string) => (await p.call('GET', `/groups/${groupId}/today`)).body as TodayDto

  /** Gioca la sfida di oggi del gruppo con questa mossa, qualunque sia il gioco. */
  const submit = async (p: Player, groupId: string, move: unknown) =>
    p.call('POST', `/groups/${groupId}/challenges/${(await todayIn(p, groupId)).date}/results`, move as object)

  /** Nei giochi a tempo: gioca i turni uno dopo l'altro (null = tempo finito senza mossa). Restituisce l'ultima risposta. */
  const playRounds = async (p: Player, groupId: string, moves: unknown[]) => {
    const attempt = `/groups/${groupId}/challenges/${(await todayIn(p, groupId)).date}/attempt`
    let last: Awaited<ReturnType<Player['call']>> | null = null
    for (const move of moves) {
      const next = await p.call('POST', `${attempt}/next`, {})
      // Si gioca tutto il turno: per i giochi di riflessi, ogni tocco del turno è già passato.
      clock.advance(next.body.current?.limitMs ?? 0)
      last = await p.call('POST', `${attempt}/move`, { move })
    }
    return last!
  }

  /**
   * Un gruppo con queste persone: la prima lo crea, le altre entrano con l'invito.
   * play(p, numero, spareggio) gioca la sfida di oggi con il gioco di prova.
   */
  const groupOf = async (...names: string[]) => {
    const people: Player[] = []
    for (const n of names) people.push(await user(n))
    const [owner, ...others] = people as [Player, ...Player[]]
    const group = await newGroup(owner)
    for (const p of others) assert.equal((await p.join(group.invite!.code)).status, 200)
    const base = `/groups/${group.id}`
    const play = (p: Player, value: number, spare = 0) => submit(p, group.id, { value, spare })
    return { people, owner, others, group, base, play, today: (p: Player = owner) => todayIn(p, group.id) }
  }

  return { db, app, ctx, clock, inbox, mailer, phone, user, newGroup, todayIn, submit, playRounds, groupOf }
}

export type Setup = Awaited<ReturnType<typeof setup>>
export type Player = Awaited<ReturnType<Setup['user']>>
