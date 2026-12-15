import type { PushDeviceInput } from '../../shared/api.ts'
import { notificationsApi } from '../api/endpoints.ts'

/**
 * - unsupported: questo browser non le riceve (o la pagina non è su HTTPS);
 * - install: iPhone e iPad le ricevono solo dall'app aggiunta alla schermata Home;
 * - denied: bloccate nei permessi del sito, si sbloccano solo da lì.
 */
export type PushState = 'unsupported' | 'install' | 'denied' | 'off' | 'on'

const isApple = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Mac') && navigator.maxTouchPoints > 1)

const supported = () =>
  window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

const toBase64Url = (buffer: ArrayBuffer | null) =>
  btoa(String.fromCharCode(...new Uint8Array(buffer ?? new ArrayBuffer(0))))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')

function fromBase64Url(value: string) {
  const binary = atob(value.replaceAll('-', '+').replaceAll('_', '/'))
  return Uint8Array.from(binary, (char) => char.charCodeAt(0))
}

const toDevice = (subscription: PushSubscription): PushDeviceInput => ({
  endpoint: subscription.endpoint,
  keys: { p256dh: toBase64Url(subscription.getKey('p256dh')), auth: toBase64Url(subscription.getKey('auth')) },
  timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
})

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration('/')
  return (await registration?.pushManager.getSubscription()) ?? null
}

export async function pushState(): Promise<PushState> {
  if (!supported()) return isApple() && window.isSecureContext ? 'install' : 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  if (Notification.permission !== 'granted') return 'off'
  return (await currentSubscription()) ? 'on' : 'off'
}

/** Chiede il permesso, iscrive questo telefono e lo comunica al server. */
export async function enablePush(publicKey: string): Promise<PushState> {
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off'
  const registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' })
  await navigator.serviceWorker.ready
  const key = fromBase64Url(publicKey)
  let subscription = await registration.pushManager.getSubscription()
  // Un'iscrizione fatta con un'altra chiave del server non riceverebbe niente: si rifà.
  const oldKey = subscription?.options.applicationServerKey
  if (subscription && (!oldKey || toBase64Url(oldKey) !== toBase64Url(key.buffer))) {
    await subscription.unsubscribe()
    subscription = null
  }
  subscription ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key })
  await notificationsApi.addDevice(toDevice(subscription))
  return 'on'
}

/** Toglie questo telefono, sul server e nel browser. */
export async function disablePush() {
  if (!supported()) return
  const subscription = await currentSubscription()
  if (!subscription) return
  await notificationsApi.removeDevice(subscription.endpoint).catch(() => undefined)
  await subscription.unsubscribe()
}

/** All'apertura dell'app: se il telefono è iscritto, il server ha l'iscrizione e il fuso aggiornati. */
export async function syncPush() {
  if (!supported() || Notification.permission !== 'granted') return
  const subscription = await currentSubscription()
  if (subscription) await notificationsApi.addDevice(toDevice(subscription))
}
