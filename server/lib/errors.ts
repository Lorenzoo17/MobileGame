import type { ApiErrorCode } from '../../shared/api.ts'

/** Errore previsto, da mostrare a chi usa l'app. Qualsiasi altro errore diventa un generico 500. */
export class AppError extends Error {
  readonly status: number
  readonly code: ApiErrorCode

  constructor(status: number, code: ApiErrorCode, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export const notFound = (message: string) => new AppError(404, 'NOT_FOUND', message)
export const forbidden = (message: string) => new AppError(403, 'FORBIDDEN', message)
