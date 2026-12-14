import assert from 'node:assert/strict'
import { test } from 'node:test'
import { setup } from './setup.ts'

test('accesso: arriva un codice, il cookie è protetto e nel database restano solo hash', async () => {
  const { db, inbox, phone } = await setup()
  const p = phone()
  assert.equal((await p.requestCode('  Marco@Test.IT ')).status, 204)
  const code = inbox.get('marco@test.it')!
  assert.match(code, /^\d{6}$/)
  assert.notEqual((db.prepare('SELECT code_hash FROM login_codes').get() as { code_hash: string }).code_hash, code)
  const res = await p.login('MARCO@test.it', `${code.slice(0, 3)} ${code.slice(3)}`)
  assert.equal(res.status, 200)
  assert.equal(res.body.email, 'marco@test.it')
  assert.equal(res.raw.cookies.length, 1)
  assert.equal(res.raw.cookies[0].httpOnly, true)
  assert.equal(res.raw.cookies[0].sameSite, 'Strict')
  assert.notEqual((db.prepare('SELECT token_hash FROM sessions').get() as { token_hash: string }).token_hash, p.cookies.get('sid'))
})

test('stessa email, stesso account da un altro telefono; dopo l’uscita la sessione non vale più', async () => {
  const { inbox, user, phone } = await setup()
  const marco = await user('marco')
  const oldSession = marco.cookies.get('sid')!
  assert.equal((await marco.call('DELETE', '/session')).status, 204)
  marco.cookies.set('sid', oldSession)
  assert.equal((await marco.call('GET', '/me')).status, 401)

  // Il codice usato non conta nei limiti: si può rientrare subito.
  const tablet = phone()
  await tablet.requestCode(marco.email)
  assert.equal((await tablet.login(marco.email, inbox.get(marco.email)!)).body.id, marco.me.id)
})

test('codice: vale una volta sola, solo per quell’email, scade, e conta solo l’ultimo', async () => {
  const { db, inbox, phone } = await setup()
  const later = () => db.exec('UPDATE login_codes SET created_at = created_at - 61000')
  const p = phone()
  const email = 'marco@test.it'
  await p.requestCode(email)
  const first = inbox.get(email)!
  assert.equal((await p.login('luca@test.it', first)).status, 401, 'email diversa')
  assert.equal((await p.login(email, first)).status, 200)
  assert.equal((await phone().login(email, first)).body.error.code, 'CODE_INVALID', 'già usato')

  later()
  await p.requestCode(email)
  const second = inbox.get(email)!
  later()
  await p.requestCode(email)
  const third = inbox.get(email)!
  if (second !== third) assert.equal((await phone().login(email, second)).status, 401, 'sostituito da uno più nuovo')
  db.exec('UPDATE login_codes SET expires_at = 1')
  assert.equal((await phone().login(email, third)).status, 401, 'scaduto')
})

test('codice: dopo 5 errori non vale più nemmeno quello giusto', async () => {
  const { inbox, phone } = await setup()
  const email = 'marco@test.it'
  await phone().requestCode(email)
  const right = inbox.get(email)!
  const wrong = right === '000000' ? '111111' : '000000'
  for (let i = 0; i < 5; i++) assert.equal((await phone().login(email, wrong)).status, 401)
  assert.equal((await phone().login(email, right)).status, 401)
})

test('non si può riempire di email la casella di qualcuno, né scoprire chi è iscritto', async () => {
  const { db, user, phone } = await setup()
  const marco = await user('marco')
  assert.equal((await phone().requestCode(marco.email)).status, 204)
  assert.equal((await phone().requestCode(marco.email)).status, 429, 'prima di un minuto')
  for (let i = 0; i < 4; i++) {
    db.exec('UPDATE login_codes SET created_at = created_at - 61000')
    assert.equal((await phone().requestCode(marco.email)).status, 204)
  }
  db.exec('UPDATE login_codes SET created_at = created_at - 61000')
  assert.equal((await phone().requestCode(marco.email)).status, 429, 'cinque in un’ora')

  db.exec('UPDATE login_codes SET created_at = 0')
  const known = await phone().requestCode(marco.email)
  const unknown = await phone().requestCode('mai.visto@test.it')
  assert.deepEqual([known.status, known.body], [unknown.status, unknown.body])
})

test('se l’email non parte lo diciamo, e si può riprovare subito', async () => {
  const { inbox, mailer, phone } = await setup()
  const working = mailer.sendLoginCode
  mailer.sendLoginCode = () => Promise.reject(new Error('server di posta spento'))
  const failed = await phone().requestCode('marco@test.it')
  assert.equal(failed.status, 502)
  assert.equal(failed.body.error.code, 'EMAIL_FAILED')
  mailer.sendLoginCode = working
  assert.equal((await phone().requestCode('marco@test.it')).status, 204)
  assert.ok(inbox.get('marco@test.it'))
})

test('il nome è unico nel gruppo, ma può cambiare da un gruppo all’altro', async () => {
  const { user, newGroup } = await setup()
  const vale = await user('vale')
  const luca = await user('luca')
  const group = await newGroup(vale)
  const code = group.invite!.code
  for (const name of ['vale', ' VALE ']) {
    const taken = await luca.join(code, name)
    assert.equal(taken.status, 409)
    assert.equal(taken.body.error.code, 'NAME_TAKEN')
  }
  assert.equal((await luca.join(code, 'Nicolò')).status, 200)
  assert.equal((await vale.call('PATCH', `/groups/${group.id}/me`, { name: 'NICOLÒ' })).status, 409, 'anche con gli accenti')

  const renamed = await luca.call('PATCH', `/groups/${group.id}/me`, { name: 'NICOLÒ' })
  assert.equal(renamed.status, 200, 'le maiuscole del proprio nome si possono cambiare')
  assert.deepEqual(renamed.body.members.map((m: { name: string }) => m.name), ['vale', 'NICOLÒ'])

  const other = await newGroup(luca, 'Cena')
  assert.equal((await vale.join(other.invite!.code, 'Presidente')).status, 200)
  assert.equal((await vale.call('GET', `/groups/${group.id}`)).body.members[0].name, 'vale')
  assert.equal((await vale.call('GET', '/me')).body.lastName, 'Presidente', 'si propone l’ultimo usato')
})

test('le email degli altri non arrivano mai', async () => {
  const { user, newGroup } = await setup()
  const vale = await user('vale')
  const luca = await user('luca')
  const group = await newGroup(vale)
  const seen = [
    await luca.call('GET', `/invites/${group.invite!.code}`),
    await luca.join(group.invite!.code),
    await luca.call('GET', '/groups'),
    await luca.call('GET', `/groups/${group.id}`),
    await luca.call('GET', `/groups/${group.id}/leaderboard`),
  ]
  for (const { status, body } of seen) {
    assert.equal(status, 200)
    assert.ok(!JSON.stringify(body).includes('@'))
  }
})

test('senza accesso le rotte private rispondono 401', async () => {
  const { phone } = await setup()
  for (const path of ['/me', '/groups', '/groups/x/today', '/invites/AAAAAAAA']) {
    assert.equal((await phone().call('GET', path)).status, 401, path)
  }
})

test('CSRF: le modifiche da un altro sito sono rifiutate', async () => {
  const { user } = await setup()
  const marco = await user('marco')
  const body = { name: 'Trappola', color: 'viola', timeZone: 'Europe/Rome', memberName: 'Marco' }
  assert.equal((await marco.call('POST', '/groups', body, 'https://sito-cattivo.example')).status, 403)
  assert.equal((await marco.call('POST', '/groups', body, '')).status, 403)
})

test('dati non validi: 400 con un messaggio leggibile', async () => {
  const { user, phone } = await setup()
  for (const email of ['marco', 'a@b', 'a b@test.it', 'a@test.it\nBcc: b@test.it', '']) {
    const res = await phone().requestCode(email)
    assert.equal(res.status, 400, email)
    assert.equal(res.body.error.code, 'VALIDATION')
  }
  for (const code of ['12345', '1234567', 'abcdef', '']) assert.equal((await phone().login('a@test.it', code)).status, 400, code)
  const marco = await user('marco')
  const valid = { name: 'Ok', color: 'viola', timeZone: 'Europe/Rome', memberName: 'Marco' }
  assert.equal((await marco.call('POST', '/groups', { ...valid, color: 'nero' })).status, 400)
  assert.equal((await marco.call('POST', '/groups', { ...valid, timeZone: 'Marte/Nord' })).status, 400)
  for (const memberName of ['a', 'nome troppo lungo davvero', '<script>', '   ', 'a\u202Eb']) {
    assert.equal((await marco.call('POST', '/groups', { ...valid, memberName })).status, 400, memberName)
  }
  assert.equal((await marco.call('POST', '/groups', { ...valid, ownerId: 'x' })).status, 400, 'campo in più')
  assert.equal((await marco.call('GET', '/groups/non-un-id')).status, 400)
})

test('profilo: si cambiano solo forma e colore', async () => {
  const { user } = await setup()
  const marco = await user('marco')
  const avatar = { shape: 'fiore', color: 'menta' }
  assert.deepEqual((await marco.call('PATCH', '/me', { avatar })).body.avatar, avatar)
  assert.deepEqual((await marco.call('GET', '/me')).body.avatar, avatar)
  assert.equal((await marco.call('PATCH', '/me', { avatar, email: 'altro@test.it' })).status, 400)
})

test('invito: lo vede solo chi ha creato il gruppo, e gli altri entrano', async () => {
  const { user, newGroup } = await setup()
  const vale = await user('vale')
  const luca = await user('luca')
  const group = await newGroup(vale)
  const code = group.invite!.code

  const preview = await luca.call('GET', `/invites/${code}`)
  assert.equal(preview.body.ownerName, 'vale')
  assert.equal(preview.body.alreadyMember, false)
  const joined = await luca.join(code)
  assert.equal(joined.body.invite, null, 'chi entra non vede il codice')
  assert.equal(joined.body.members.length, 2)
  assert.equal((await luca.join(code)).body.members.length, 2, 'due volte non duplica')
  assert.equal((await luca.call('POST', `/groups/${group.id}/invite`)).status, 403)

  const renewed = (await vale.call('POST', `/groups/${group.id}/invite`)).body.code
  assert.notEqual(renewed, code)
  const sara = await user('sara')
  assert.equal((await sara.join(code)).status, 404, 'il vecchio invito è annullato')
})

test('invito scaduto e gruppo pieno', async () => {
  const { db, user, newGroup } = await setup()
  const owner = await user('owner')
  const group = await newGroup(owner)
  const code = group.invite!.code
  for (let i = 0; i < 7; i++) {
    assert.equal((await (await user(`amico${i}`)).join(code)).status, 200)
  }
  const late = await user('tardi')
  assert.equal((await late.join(code)).body.error.code, 'GROUP_FULL')
  db.exec('UPDATE invites SET expires_at = 0')
  assert.equal((await late.call('GET', `/invites/${code}`)).status, 404)
  assert.equal((await owner.call('GET', `/groups/${group.id}`)).body.invite, null)
})

test('chi è fuori dal gruppo non vede e non tocca nulla', async () => {
  const { user, newGroup } = await setup()
  const vale = await user('vale')
  const intruder = await user('intruso')
  const { id } = await newGroup(vale)
  for (const [method, path] of [
    ['GET', `/groups/${id}`], ['GET', `/groups/${id}/today`], ['GET', `/groups/${id}/leaderboard`],
    ['PATCH', `/groups/${id}/me`], ['DELETE', `/groups/${id}`], ['POST', `/groups/${id}/invite`], ['DELETE', `/groups/${id}/members/${vale.me.id}`],
  ] as const) {
    assert.equal((await intruder.call(method, path, method === 'PATCH' ? { name: 'Spia' } : undefined)).status, 404, `${method} ${path}`)
  }
  assert.deepEqual((await intruder.call('GET', '/groups')).body, [])
})

test('uscire, far uscire, eliminare', async () => {
  const { user, newGroup } = await setup()
  const vale = await user('vale')
  const luca = await user('luca')
  const sara = await user('sara')
  const group = await newGroup(vale)
  const members = `/groups/${group.id}/members`
  for (const p of [luca, sara]) await p.join(group.invite!.code)

  assert.equal((await luca.call('DELETE', `${members}/${sara.me.id}`)).status, 403, 'solo chi l’ha creato')
  assert.equal((await luca.call('DELETE', `/groups/${group.id}`)).status, 403)
  assert.equal((await vale.call('DELETE', `${members}/${vale.me.id}`)).status, 403)
  assert.equal((await vale.call('DELETE', `${members}/${sara.me.id}`)).status, 204)
  assert.equal((await sara.call('GET', `/groups/${group.id}`)).status, 404)
  assert.equal((await luca.call('DELETE', `${members}/${luca.me.id}`)).status, 204)
  assert.equal((await vale.call('DELETE', `/groups/${group.id}`)).status, 204)
  assert.deepEqual((await vale.call('GET', '/groups')).body, [])
})

test('oggi e classifica', async () => {
  const { user, newGroup } = await setup()
  const vale = await user('vale')
  const { id } = await newGroup(vale)
  const today = (await vale.call('GET', `/groups/${id}/today`)).body
  assert.deepEqual(today.playedIds, [])
  assert.ok(today.game.name)
  const board = (await vale.call('GET', `/groups/${id}/leaderboard?season=previous`)).body
  assert.equal(board.standings[0].player.name, 'vale')
  assert.equal(board.challengesPlayed, 0)
  assert.equal((await vale.call('GET', `/groups/${id}/leaderboard?season=boh`)).status, 400)
})

test('troppi tentativi di accesso: 429', async () => {
  const { phone } = await setup()
  const p = phone()
  for (let i = 0; i < 10; i++) await p.login('x@test.it', '000000')
  const res = await p.login('x@test.it', '000000')
  assert.equal(res.status, 429)
  assert.equal(res.body.error.code, 'RATE_LIMITED')
})

test('intestazioni di sicurezza', async () => {
  const { app } = await setup()
  const { headers } = await app.inject('/api/me')
  assert.match(String(headers['content-security-policy']), /default-src 'self'/)
  assert.equal(headers['x-content-type-options'], 'nosniff')
  assert.equal(headers['cache-control'], 'no-store')
})
