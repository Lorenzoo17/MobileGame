// La libreria non ha i tipi: qui solo quello che usiamo.
declare module 'web-push' {
  export type RequestDetails = {
    method: 'POST'
    headers: Record<string, string | number>
    body: Buffer | null
    endpoint: string
  }
  export function generateVAPIDKeys(): { publicKey: string; privateKey: string }
  export function generateRequestDetails(
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
    payload: string,
    options: {
      vapidDetails: { subject: string; publicKey: string; privateKey: string }
      TTL: number
      urgency: 'very-low' | 'low' | 'normal' | 'high'
      topic?: string
      contentEncoding: 'aes128gcm'
    },
  ): RequestDetails
}
