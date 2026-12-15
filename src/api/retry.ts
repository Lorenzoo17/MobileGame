import { ApiError } from './http.ts'

/**
 * Quante volte riprovare l'invio di una partita. Solo se la rete è caduta: il server
 * risponde ALREADY_PLAYED se la mossa era già arrivata, quindi riprovare non la conta mai due volte.
 */
export const retryWhenOffline = (failures: number, error: Error) =>
  failures < 3 && error instanceof ApiError && error.code === 'OFFLINE'

export const retryDelay = (attempt: number) => 1000 * 2 ** attempt
