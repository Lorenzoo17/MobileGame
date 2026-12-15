import assert from 'node:assert/strict'
import { buildApp } from '../server/app.ts'
import { openDatabase } from '../server/db/database.ts'
import type { GroupDto, MeDto } from '../shared/api.ts'

const ORIGIN = 'http://localhost'

/** Server in memoria e telefoni finti, per provare le API come le usa l'app. */
export async function setup() {
  const db = openDatabase(':memory:')
  /** Le email "arrivate": l'ultimo codice per ogni indirizzo. */
  const inbox = new Map<string, string>()
  const mailer = { sendLoginCode: async (email: string, code: string) => void inbox.set(email, code) }
  const app = await buildApp({ db, mailer, vapidPublicKey: 'chiave-di-prova' })
  let lastIp = 0

  /** Un telefono: ricorda i cookie come farebbe un browser. Ognuno ha il suo IP, così i limiti non si sommano. */
  const phone = () => {
    const cookies = new Map<string, string>()
    const remoteAddress = `10.0.0.${++lastIp}`
    const call = async (method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', url: string, body?: object, origin = ORIGIN) => {
      const response = await app.inject({
        method, url: `/api${url}`, remoteAddress, cookies: Object.fromEntries(cookies),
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
  const newGroup = async (owner: Awaited<ReturnType<typeof user>>, name = 'Calcetto') => {
    const res = await owner.call('POST', '/groups', { name, color: 'viola', timeZone: 'Europe/Rome', memberName: owner.name })
    assert.equal(res.status, 201)
    return res.body as GroupDto
  }
  return { db, app, inbox, mailer, phone, user, newGroup }
}
