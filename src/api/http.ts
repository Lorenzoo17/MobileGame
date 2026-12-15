import type { ApiErrorCode, ApiErrorDto } from '../../shared/api.ts'

export class ApiError extends Error {
  readonly code: ApiErrorCode | 'OFFLINE'

  constructor(code: ApiErrorCode | 'OFFLINE', message: string) {
    super(message)
    this.code = code
  }
}

const isApiError = (value: unknown): value is ApiErrorDto =>
  typeof value === 'object' && value !== null && 'error' in value

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      ...(body !== undefined && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    })
  } catch {
    throw new ApiError('OFFLINE', 'Connessione assente. Controlla la rete e riprova.')
  }
  if (response.status === 204) return undefined as T

  const data: unknown = await response.json().catch(() => null)
  if (response.ok) return data as T
  if (isApiError(data)) throw new ApiError(data.error.code, data.error.message)
  throw new ApiError('OFFLINE', 'Il server non risponde. Riprova tra poco.')
}

export const http = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  put: <T = void>(path: string, body?: unknown) => request<T>('PUT', path, body),
  delete: (path: string, body?: unknown) => request<void>('DELETE', path, body),
}
