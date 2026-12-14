import { createHash, randomBytes, randomInt } from 'node:crypto'
import { CODE_ALPHABET, CODE_LENGTH } from '../../shared/api.ts'

/** 256 bit casuali: impossibile da indovinare. */
export const createToken = () => randomBytes(32).toString('base64url')

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/** Codice di accesso via email: 6 cifre. Lo proteggono la scadenza e i pochi tentativi. */
export const createLoginCode = () => String(randomInt(1_000_000)).padStart(6, '0')

/** Codice breve da leggere e digitare a mano. */
export const createCode = () =>
  Array.from({ length: CODE_LENGTH }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')
