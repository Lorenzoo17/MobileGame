import assert from 'node:assert/strict'
import { createECDH, randomBytes } from 'node:crypto'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { generateRequestDetails } from 'web-push'
import type { ChallengeDto, NotificationSettingsDto, TodayDto } from '../shared/api.ts'
import { allRoutes, checkRoute, type FerryMap } from '../shared/ferry.ts'
import { createDaos } from '../server/dao/index.ts'
import { createWebPushSender, loadVapidKeys, type PushDevice, type PushMessage } from '../server/lib/push.ts'
import { addDays, dayIn, startOfDay } from '../server/lib/season.ts'
import { createPushScheduler, inQuietHours, REMINDER_MS } from '../server/services/pushScheduler.ts'
import { setup } from './setup.ts'

const device = (name: string) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
  keys: {
    p256dh: (() => { const e = createECDH('prime256v1'); e.generateKeys(); return e.getPublicKey('base64url') })(),
    auth: randomBytes(16).toString('base64url'),
  },
  timeZone: 'Europe/Rome',
})

test('orari silenziosi, anche a cavallo della mezzanotte', () => {
  assert.equal(inQuietHours(23 * 60, 22 * 60, 8 * 60), true)
  assert.equal(inQuietHours(7 * 60 + 59, 22 * 60, 8 * 60), true)
  assert.equal(inQuietHours(8 * 60, 22 * 60, 8 * 60), false)
  assert.equal(inQuietHours(14 * 60, 13 * 60, 15 * 60), true)
  assert.equal(inQuietHours(15 * 60, 13 * 60, 15 * 60), false)
})

test('iscrizione del telefono: solo servizi push veri e chiavi giuste', async () => {
  const { user } = await setup()
  const vale = await user('vale')
  const put = (body: object) => vale.call('PUT', '/notifications/devices', body)
  const ok = device('vale')
  for (const endpoint of [
    'https://example.com/push',
    'http://fcm.googleapis.com/fcm/send/x',
    'https://fcm.googleapis.com:8443/fcm/send/x',
    'https://127.0.0.1/x',
    'https://user:pw@fcm.googleapis.com/x',
    'https://fcm.googleapis.com.example.com/x',
  ]) {
    assert.equal((await put({ ...ok, endpoint })).status, 400, endpoint)
  }
  assert.equal((await put({ ...ok, keys: { ...ok.keys, auth: 'corta' } })).status, 400)
  assert.equal((await put({ ...ok, timeZone: 'Marte/Base' })).status, 400)
  assert.equal((await put(ok)).status, 204)
  assert.equal((await put({ ...ok, endpoint: 'https://web.push.apple.com/abc' })).status, 204)
  assert.equal((await put({ ...ok, endpoint: 'https://wns2-par02p.notify.windows.com/w/?token=abc' })).status, 204)
  assert.equal((await vale.call('PUT', '/notifications/devices', ok, 'https://altro.it')).status, 403, 'difesa CSRF')
})

test('preferenze: orari silenziosi e notifiche per gruppo', async () => {
  const { user, newGroup } = await setup()
  const vale = await user('vale')
  const luca = await user('luca')
  const group = await newGroup(vale)
  const start = (await vale.call('GET', '/notifications')).body as NotificationSettingsDto
  assert.equal(start.publicKey, 'chiave-di-prova')
  assert.deepEqual(start.quiet, { from: 22 * 60, to: 8 * 60 }, 'di base 22:00–8:00')
  assert.deepEqual(start.groups.map((g) => [g.name, g.open, g.reminder]), [['Calcetto', true, true]])

  assert.equal((await vale.call('PATCH', '/notifications', { quiet: { from: 600, to: 600 } })).status, 400)
  assert.equal((await vale.call('PATCH', '/notifications', { quiet: { from: 0, to: 1440 } })).status, 400)
  const quiet = (await vale.call('PATCH', '/notifications', { quiet: { from: 23 * 60, to: 7 * 60 } })).body
  assert.deepEqual(quiet.quiet, { from: 23 * 60, to: 7 * 60 })
  assert.equal((await vale.call('PATCH', '/notifications', { quiet: null })).body.quiet, null)

  const url = `/notifications/groups/${group.id}`
  assert.equal((await luca.call('PATCH', url, { open: false })).status, 404, 'non è nel gruppo')
  assert.equal((await vale.call('PATCH', url, {})).status, 400)
  const changed = (await vale.call('PATCH', url, { reminder: false })).body as NotificationSettingsDto
  assert.deepEqual(changed.groups.map((g) => [g.open, g.reminder]), [[true, false]])
})

test('le notifiche della giornata: apertura, orari silenziosi, promemoria a chi manca', async () => {
  const { db, user, newGroup } = await setup()
  const [vale, luca, sara, ugo] = [await user('vale'), await user('luca'), await user('sara'), await user('ugo')]
  const group = await newGroup(vale)
  for (const p of [luca, sara, ugo]) await p.join(group.invite!.code)
  for (const p of [vale, luca, sara]) assert.equal((await p.call('PUT', '/notifications/devices', device(p.name))).status, 204)
  // ugo non ha iscritto nessun telefono; sara ha spento tutto; vale non ha orari silenziosi.
  await sara.call('PATCH', `/notifications/groups/${group.id}`, { open: false, reminder: false })
  await vale.call('PATCH', '/notifications', { quiet: null })

  const sent: { to: string; message: PushMessage; urgency: string }[] = []
  const scheduler = createPushScheduler(createDaos(db), async (d: PushDevice, message, options) => {
    sent.push({ to: d.endpoint.split('/').at(-1)!, message, urgency: options.urgency })
    return 'sent'
  })
  const tz = 'Europe/Rome'
  const day = dayIn(tz, Date.now())
  const opensAt = startOfDay(day, tz)
  const closesAt = startOfDay(addDays(day, 1), tz)
  const round = async (at: number) => {
    sent.length = 0
    await scheduler.tick(at)
    return sent.map((s) => s.to).sort()
  }

  assert.deepEqual(await round(opensAt + 60_000), ['vale'], 'a mezzanotte luca dorme (22–8)')
  assert.equal(sent[0]!.message.title, 'Calcetto')
  assert.equal(sent[0]!.message.url, `/gruppi/${group.id}`)
  assert.match(sent[0]!.message.body, /la sfida di oggi è aperta/)
  assert.deepEqual(await round(opensAt + 120_000), [], 'una volta sola')
  assert.deepEqual(await round(opensAt + 9 * 3_600_000), ['luca'], 'luca appena finiti gli orari silenziosi')

  // Luca gioca: il promemoria arriva solo a vale.
  const today = (await luca.call('GET', `/groups/${group.id}/today`)).body as TodayDto
  const { data: map } = (await luca.call('GET', `/groups/${group.id}/challenges/${today.date}`)).body as ChallengeDto<FerryMap>
  const route = allRoutes(map).find((r) => checkRoute(map, r).valid)!
  assert.equal((await luca.call('POST', `/groups/${group.id}/challenges/${today.date}/results`, { route })).status, 201)

  assert.deepEqual(await round(closesAt - REMINDER_MS - 60_000), [], 'troppo presto')
  assert.deepEqual(await round(closesAt - REMINDER_MS + 60_000), ['vale'])
  assert.match(sent[0]!.message.body, /Mancano 3 ore/)
  assert.equal(sent[0]!.urgency, 'high')
  assert.deepEqual(await round(closesAt - 60_000), [])

  // Chi esce dal gruppo non riceve più nulla.
  await vale.call('DELETE', `/groups/${group.id}/members/${luca.me.id}`)
  const next = addDays(day, 1)
  assert.deepEqual(await round(startOfDay(next, tz) + 10 * 3_600_000), ['vale'])
})

test('i telefoni non più iscritti si dimenticano; ognuno toglie solo i suoi', async () => {
  const { db, user, newGroup } = await setup()
  const vale = await user('vale')
  const luca = await user('luca')
  await newGroup(vale)
  await vale.call('PATCH', '/notifications', { quiet: null })
  const [vecchio, nuovo] = [device('vecchio'), device('nuovo')]
  await vale.call('PUT', '/notifications/devices', vecchio)
  await vale.call('PUT', '/notifications/devices', nuovo)
  const daos = createDaos(db)

  await luca.call('DELETE', '/notifications/devices', { endpoint: nuovo.endpoint })
  assert.equal(daos.push.listDevices(vale.me.id).length, 2, 'luca non può togliere i telefoni di vale')

  const scheduler = createPushScheduler(daos, async (d) => (d.endpoint === vecchio.endpoint ? 'gone' : 'sent'))
  const day = dayIn('Europe/Rome', Date.now())
  assert.equal(await scheduler.tick(startOfDay(day, 'Europe/Rome') + 10 * 3_600_000), 1)
  assert.deepEqual(daos.push.listDevices(vale.me.id).map((d) => d.endpoint), [nuovo.endpoint])

  assert.equal((await vale.call('DELETE', '/notifications/devices', { endpoint: nuovo.endpoint })).status, 204)
  assert.deepEqual(daos.push.listDevices(vale.me.id), [])

  // Lo stesso telefono passa a un altro account: le notifiche seguono chi c'è adesso.
  await vale.call('PUT', '/notifications/devices', nuovo)
  await luca.call('PUT', '/notifications/devices', nuovo)
  assert.deepEqual(daos.push.listDevices(vale.me.id), [])
  assert.equal(daos.push.listDevices(luca.me.id).length, 1)
})

test('chiavi VAPID: create una volta, private, e valide per cifrare', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'vapid-'))
  try {
    const first = loadVapidKeys(dir, {})
    assert.deepEqual(loadVapidKeys(dir, {}), first, 'restano le stesse')
    if (process.platform !== 'win32') assert.equal(statSync(join(dir, 'vapid.json')).mode & 0o077, 0)
    const { headers, body } = generateRequestDetails(
      { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: device('x').keys },
      '{"title":"Prova"}',
      { vapidDetails: first, TTL: 60, urgency: 'normal', contentEncoding: 'aes128gcm' },
    )
    assert.match(String(headers.Authorization), /^vapid t=.+, k=/)
    assert.ok(body && body.length > 0)
    // Verso indirizzi che non sono servizi push non parte niente.
    const send = createWebPushSender(first)
    assert.equal(await send({ endpoint: 'https://127.0.0.1/x', ...{ p256dh: 'a', auth: 'b' } }, { title: '', body: '', url: '/', tag: '' }, { ttl: 60, urgency: 'normal', topic: 'x' }), 'gone')
  } finally {
    rmSync(dir, { recursive: true })
  }
})
