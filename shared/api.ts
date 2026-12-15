/**
 * Contratto tra client e server: schemi di ciò che arriva (validati dal server)
 * e tipi di ciò che viene restituito.
 */
import { z } from 'zod'
import { AVATAR_COLORS, AVATAR_SHAPES, GROUP_COLORS } from './avatar.ts'
import type { AvatarColor, AvatarShape, GroupColor } from './avatar.ts'
import type { GameInfo } from './games.ts'
import type { SeasonDates, SeasonWeek } from './season.ts'

export const MAX_GROUP_MEMBERS = 8
export const MAX_GROUPS_PER_USER = 20

/** Alfabeto senza caratteri ambigui (0/O, 1/I/L). */
export const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const CODE_LENGTH = 8

/** "abcd-efgh" e "ABCD EFGH" diventano "ABCDEFGH". */
export const normalizeCode = (value: string) => value.toUpperCase().replace(/[\s-]/g, '')

// ---------- Richieste ----------

/** Il nome dentro un gruppo. */
export const memberNameSchema = z
  .string()
  .transform((value) => value.normalize('NFC').trim().replace(/\s+/g, ' '))
  .pipe(
    z
      .string()
      .min(2, 'Servono almeno 2 caratteri.')
      .max(16, 'Massimo 16 caratteri.')
      .regex(/^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._'’-]*$/u, 'Usa lettere, numeri, spazi, punti o trattini.'),
  )

export const codeSchema = z
  .string()
  .max(32)
  .transform(normalizeCode)
  .pipe(z.string().regex(new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`), 'Il codice ha 8 caratteri. Controlla di averlo scritto bene.'))

export const emailSchema = z.string().trim().toLowerCase().max(254).pipe(z.email('Controlla l’indirizzo email.'))

export const loginCodeSchema = z
  .string()
  .max(20)
  .transform((value) => value.replace(/\s/g, ''))
  .pipe(z.string().regex(/^\d{6}$/, 'Il codice ha 6 cifre.'))

export const requestCodeSchema = z.strictObject({ email: emailSchema })
export type RequestCodeInput = z.input<typeof requestCodeSchema>

export const loginSchema = z.strictObject({ email: emailSchema, code: loginCodeSchema })
export type LoginInput = z.input<typeof loginSchema>

export const avatarSchema = z.strictObject({
  shape: z.enum(AVATAR_SHAPES),
  color: z.enum(AVATAR_COLORS),
})

export const updateProfileSchema = z.strictObject({ avatar: avatarSchema })
export type UpdateProfileInput = z.input<typeof updateProfileSchema>

const isTimeZone = (value: string) => {
  try {
    new Intl.DateTimeFormat('it', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export const createGroupSchema = z.strictObject({
  name: z.string().trim().min(2, 'Servono almeno 2 caratteri.').max(24, 'Massimo 24 caratteri.'),
  color: z.enum(GROUP_COLORS),
  /** Come si chiama, in questo gruppo, chi lo crea. */
  memberName: memberNameSchema,
  timeZone: z.string().max(64).refine(isTimeZone, 'Fuso orario non valido.'),
})
export type CreateGroupInput = z.input<typeof createGroupSchema>

/** Entrare in un gruppo o cambiare nome: in entrambi i casi serve solo il nome. */
export const memberSchema = z.strictObject({ name: memberNameSchema })
export type MemberInput = z.input<typeof memberSchema>

export const seasonSchema = z.enum(['current', 'previous'])
export type SeasonChoice = z.infer<typeof seasonSchema>

// ---------- Risposte ----------

export type AvatarDto = { shape: AvatarShape; color: AvatarColor }
/** Una persona vista dentro un gruppo: il nome vale solo lì. */
export type PlayerDto = { id: string; name: string; avatar: AvatarDto }
/** Il proprio account. L'email non arriva mai agli altri. */
export type MeDto = {
  id: string
  email: string
  avatar: AvatarDto
  /** L'ultimo nome usato in un gruppo, da proporre nel prossimo. */
  lastName: string | null
}

export type GroupSummaryDto = {
  id: string
  name: string
  color: GroupColor
  members: PlayerDto[]
  playedToday: number
  /** Chi guarda può ancora giocare la sfida di oggi. */
  myTurn: boolean
}

export type InviteDto = { code: string; expiresAt: number }

export type GroupDto = {
  id: string
  name: string
  color: GroupColor
  ownerId: string
  members: PlayerDto[]
  /** Presente solo per chi ha creato il gruppo. */
  invite: InviteDto | null
}

export type InvitePreviewDto = {
  groupId: string
  groupName: string
  color: GroupColor
  ownerName: string
  members: PlayerDto[]
  alreadyMember: boolean
  full: boolean
}

/** La stagione vista da un giorno: date, settimana e moltiplicatore dei punti. */
export type SeasonInfoDto = SeasonDates & { week: SeasonWeek; multiplier: number }

/** Il proprio risultato: punteggio del gioco, precisione (100 = perfetto) e punti per la classifica. */
export type MyResultDto = { score: number; accuracy: number; points: number }

export type TodayDto = {
  date: string
  challengeId: string
  game: GameInfo
  /** Chi è nel gruppo adesso: se cambia, l'app ricarica membri e classifica. */
  memberIds: string[]
  playedIds: string[]
  /** Hanno giocato tutti: chi entra adesso nel gruppo gioca da domani. */
  closed: boolean
  /** Quando finisce la giornata nel fuso del gruppo, in millisecondi. Per il conto alla rovescia. */
  closesAt: number
  season: SeasonInfoDto
  /** Il proprio risultato, se si è già giocato. Punti provvisori finché la giornata non è chiusa. */
  mine: MyResultDto | null
  /** L'ultima sfida passata da rivedere, se esiste. */
  previousDate: string | null
}

/** La sfida di un giorno. data ha la forma decisa dal gioco: la legge solo il suo modulo nell'app. */
export type ChallengeDto<Data = unknown> = {
  id: string
  date: string
  game: GameInfo
  rulesVersion: number
  data: Data
}

/** Il risultato comune di una persona, uguale per tutti i giochi. */
export type ChallengeEntryDto<Move = unknown> = {
  player: PlayerDto
  position: number
  /** Punteggio del gioco (nel Traghetto, i passeggeri). */
  score: number
  /** Spareggio a parità di punteggio (nel Traghetto, il carburante avanzato). */
  tiebreak: number
  /** Da 0 a 100: quanto ci si è avvicinati al risultato perfetto. */
  accuracy: number
  /** Amici battuti in questa giornata. */
  beaten: number
  /** Punti per la classifica della stagione. */
  points: number
  move: Move | null
}

export type ChallengeResultsDto<Data = unknown, Move = unknown> = ChallengeDto<Data> & {
  closed: boolean
  /** La classifica in cui contano questi punti. Vuota se la stagione è più vecchia della precedente. */
  season: SeasonChoice | null
  /** Moltiplicatore dei punti in quel giorno. */
  multiplier: number
  /** Il punteggio perfetto, che vale precisione 100. */
  bestScore: number
  entries: ChallengeEntryDto<Move>[]
  waiting: PlayerDto[]
}

export type StandingDto = {
  player: PlayerDto
  position: number
  points: number
  daysPlayed: number
  /** Qualcuno ha già giocato oggi, questa persona no. */
  waitingToday: boolean
}

export type LeaderboardDto = SeasonDates & {
  /** Stagione finita: la classifica è quella salvata alla chiusura e non cambia più. */
  final: boolean
  /** Sfide giocate in questa stagione, compresa quella di oggi. */
  challengesPlayed: number
  /** Comprende la sfida di oggi, ma c'è ancora chi deve giocarla. */
  provisional: boolean
  standings: StandingDto[]
}

export type ApiErrorCode =
  | 'VALIDATION'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'CODE_INVALID'
  | 'EMAIL_FAILED'
  | 'NAME_TAKEN'
  | 'GROUP_FULL'
  | 'BLOCKED'
  | 'TOO_MANY_GROUPS'
  | 'ALREADY_PLAYED'
  | 'CHALLENGE_CLOSED'
  | 'INVALID_MOVE'
  | 'PLAY_FIRST'
  | 'RATE_LIMITED'
  | 'INTERNAL'

export type ApiErrorDto = { error: { code: ApiErrorCode; message: string } }
