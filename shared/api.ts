/**
 * Contratto tra client e server: schemi di ciò che arriva (validati dal server)
 * e tipi di ciò che viene restituito.
 */
import { z } from 'zod'
import { DECORATION_IDS, type DecorationId, type StallStats } from './achievements.ts'
import { AVATAR_COLORS, AVATAR_SHAPES, GROUP_COLORS } from './avatar.ts'
import type { AvatarColor, AvatarShape, GroupColor } from './avatar.ts'
import type { GameInfo } from './games.ts'
import type { SeasonDates, SeasonWeek } from './season.ts'

export const MAX_GROUP_MEMBERS = 8
export const MAX_GROUPS_PER_USER = 20

/** Quante volte al giorno si può giocare la sfida di un gruppo: conta il risultato migliore. */
export const MAX_ATTEMPTS = 2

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

/** Per eliminare l'account si riscrive la propria email. */
export const deleteAccountSchema = z.strictObject({ email: emailSchema })
export type UpdateProfileInput = z.input<typeof updateProfileSchema>

export const isTimeZone = (value: string) => {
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

/** Il bancone: chi lo gestisce può cambiarne nome e colore. */
export const updateGroupSchema = createGroupSchema
  .pick({ name: true, color: true })
  .partial()
  .strict()
  .refine((input) => input.name !== undefined || input.color !== undefined, 'Niente da cambiare.')
export type UpdateGroupInput = z.input<typeof updateGroupSchema>

export const transferSchema = z.strictObject({ userId: z.uuid() })

/** La decorazione del bancone: una di quelle sbloccate, oppure null per toglierla. */
export const decorationSchema = z.strictObject({ decoration: z.enum(DECORATION_IDS).nullable() })
export type DecorationInput = z.input<typeof decorationSchema>

/** I numeri dei traguardi di squadra: le decorazioni sbloccate si ricavano con progressOf. */
export type StallGoalsDto = { stats: StallStats }

/** Le reazioni possibili ai risultati degli amici. */
export const REACTIONS = ['👏', '🔥', '😂', '😮', '😭'] as const
export type ReactionEmoji = (typeof REACTIONS)[number]
export const reactionSchema = z.strictObject({ emoji: z.enum(REACTIONS) })

/** Entrare in un gruppo o cambiare nome: in entrambi i casi serve solo il nome. */
// ---------- Notifiche ----------

/**
 * I servizi push dei browser (Chrome, Firefox, Safari, Edge). Il server manda richieste solo lì:
 * un indirizzo qualsiasi permetterebbe di usarlo per raggiungere altri siti o la rete interna.
 */
export function isPushService(endpoint: string) {
  const url = URL.parse(endpoint)
  if (!url || url.protocol !== 'https:' || url.port !== '' || url.username || url.password) return false
  const host = url.hostname
  return (
    host === 'fcm.googleapis.com' ||
    host === 'updates.push.services.mozilla.com' ||
    host === 'web.push.apple.com' ||
    host.endsWith('.push.apple.com') ||
    host.endsWith('.notify.windows.com')
  )
}

/** Una chiave in base64url che, decodificata, è lunga esattamente bytes. */
const base64Key = (bytes: number) =>
  z
    .string()
    .length(Math.ceil((bytes * 4) / 3))
    .regex(/^[A-Za-z0-9_-]+$/, 'Chiave non valida.')

export const pushDeviceSchema = z.strictObject({
  endpoint: z.string().max(2048).refine(isPushService, 'Servizio di notifiche non riconosciuto.'),
  keys: z.strictObject({ p256dh: base64Key(65), auth: base64Key(16) }),
  timeZone: z.string().max(64).refine(isTimeZone, 'Fuso orario non valido.'),
})
export type PushDeviceInput = z.input<typeof pushDeviceSchema>

export const forgetDeviceSchema = pushDeviceSchema.pick({ endpoint: true })

const minuteOfDay = z.number().int().min(0).max(1439)
export const quietHoursSchema = z
  .strictObject({ from: minuteOfDay, to: minuteOfDay })
  .refine((q) => q.from !== q.to, 'Inizio e fine devono essere diversi.')
export type QuietHours = z.infer<typeof quietHoursSchema>

export const notificationSettingsSchema = z.strictObject({ quiet: quietHoursSchema.nullable() })

export const groupNotificationsSchema = z
  .strictObject({ open: z.boolean(), reminder: z.boolean() })
  .partial()
  .refine((input) => input.open !== undefined || input.reminder !== undefined, 'Niente da cambiare.')
export type GroupNotificationsInput = z.input<typeof groupNotificationsSchema>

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
  /** Ha già visto le schermate di benvenuto. */
  onboarded: boolean
}

export type GroupSummaryDto = {
  id: string
  name: string
  color: GroupColor
  decoration: DecorationId | null
  members: PlayerDto[]
  playedToday: number
  /** Chi guarda non ha ancora giocato la sfida di oggi. */
  myTurn: boolean
  /** Il gioco di oggi. */
  gameName: string
  /** I propri gettoni del mese e il posto in classifica (null senza partite). */
  points: number
  position: number | null
}

export type InviteDto = { code: string; expiresAt: number }

export type GroupDto = {
  id: string
  name: string
  color: GroupColor
  /** La decorazione del tendone, uguale per tutti. */
  decoration: DecorationId | null
  ownerId: string
  members: PlayerDto[]
  /** Presente solo per chi gestisce il bancone. */
  invite: InviteDto | null
  /** Chi non può rientrare. Solo per chi gestisce il bancone, vuoto per gli altri. */
  blocked: PlayerDto[]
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
export type MyResultDto = { score: number; accuracy: number; points: number; forfeit: boolean }

/** I propri tentativi di oggi. */
export type MyAttemptsDto = {
  max: number
  /** Quanti se ne possono ancora cominciare. */
  left: number
  /** Ce n'è uno cominciato e non finito. */
  open: boolean
  /** Quelli finiti, in ordine: in classifica va il migliore. */
  done: { number: number; score: number; accuracy: number; forfeit: boolean }[]
}

/** Il proprio mese, oggi compreso: gettoni, posto in classifica (null senza partite), sfide giocate e l'ultima. */
export type MyMonthDto = { points: number; position: number | null; played: number; lastDay: string | null }

export type TodayDto = {
  date: string
  challengeId: string
  game: GameInfo
  /** Chi è nel gruppo adesso: se cambia, l'app ricarica membri e classifica. */
  memberIds: string[]
  playedIds: string[]
  /** Nessuno ha più tentativi: i punti di oggi sono definitivi. */
  closed: boolean
  /** Quando finisce la giornata nel fuso del gruppo, in millisecondi. Per il conto alla rovescia. */
  closesAt: number
  season: SeasonInfoDto
  /** Il proprio risultato, se si è già giocato. Punti provvisori finché la giornata non è chiusa. */
  mine: MyResultDto | null
  attempts: MyAttemptsDto
  /** La prova di oggi è ancora da usare. */
  practice: boolean
  month: MyMonthDto
  /** L'ultima sfida passata da rivedere, se esiste. */
  previousDate: string | null
}

/** La sfida di un giorno. data ha la forma decisa dal gioco: la legge solo il suo modulo nell'app. */
export type ChallengeDto<Data = unknown> = {
  id: string
  date: string
  game: GameInfo
  rulesVersion: number
  /** Nei giochi a tempo resta nascosta (null) finché non hai giocato: i turni si scoprono uno alla volta. */
  data: Data | null
}

/** Una partita a turni con il tempo, vista da chi la gioca. Il tempo lo conta il server. */
export type AttemptDto<View = unknown, RoundMove = unknown> = {
  /** Quale tentativo della giornata è: l'ultimo cominciato, o il primo se non si è ancora giocato. */
  number: number
  /** Quanti se ne possono ancora cominciare, oltre a questo. */
  left: number
  /** Quanti turni ci sono. */
  total: number
  /** I turni finiti: cosa c'era da giocare e la mossa (null = tempo finito senza mossa). */
  done: { view: View; move: RoundMove | null }[]
  /** Il turno in corso, con il tempo che resta. */
  current: { view: View; limitMs: number; remainingMs: number } | null
  /** C'è il risultato: partita finita, oppure abbandonata. */
  finished: boolean
  /** Abbandonata a metà: sfida persa, zero punti. */
  forfeit: boolean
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
  /** Partita a tempo abbandonata: sfida persa, zero punti. */
  forfeit: boolean
  /** Il tentativo da cui viene: dice con quale delle due partite si confronta la mossa. */
  attempt: number
  move: Move | null
  /** Reazioni degli amici a questo risultato, una per persona. */
  reactions: { emoji: ReactionEmoji; fromId: string }[]
}

export type ChallengeResultsDto<Data = unknown, Move = unknown> = ChallengeDto<Data> & {
  closed: boolean
  /** La classifica in cui contano questi punti. Vuota se la stagione è più vecchia della precedente. */
  season: SeasonChoice | null
  /** Moltiplicatore dei punti in quel giorno. */
  multiplier: number
  /** Il punteggio massimo, per i giochi che ne hanno uno. */
  bestScore: number | null
  /** La partita del secondo tentativo: null se nessuno l'ha giocata, o se chi guarda deve ancora giocarla. */
  second: { data: Data; bestScore: number | null } | null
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

/** Un giorno della stagione in cui si è giocato. */
export type CalendarDayDto = { date: string; players: number; mine: boolean }

/** Le partite di un giorno, per i grafici: i gettoni di chi ha giocato. */
export type TrendDayDto = { date: string; plays: { playerId: string; points: number }[] }

export type SeasonSummaryDto = { challenges: number; plays: number; perfect: number; players: number }

export type LeaderboardDto = SeasonDates & {
  /** Oggi, nel fuso del gruppo. */
  today: string
  /** I giorni giocati, per il calendario. */
  days: CalendarDayDto[]
  /** Il riepilogo del bancone, a stagione finita. */
  summary: SeasonSummaryDto | null
  /** Stagione finita: la classifica è quella salvata alla chiusura e non cambia più. */
  final: boolean
  /** Sfide giocate in questa stagione, compresa quella di oggi. */
  challengesPlayed: number
  /** Comprende la sfida di oggi, ma c'è ancora chi deve giocarla. */
  provisional: boolean
  standings: StandingDto[]
  /** I giorni giocati, in ordine: solo chi è in classifica. */
  trend: TrendDayDto[]
}

export type SupportDto = { email: string | null }

export type ProfileGameDto = { game: GameInfo; plays: number; bestScore: number; bestAccuracy: number }

export type ProfilePlayDto = {
  groupId: string
  groupName: string
  date: string
  game: GameInfo
  score: number
  accuracy: number
  position: number
  /** Quanti hanno giocato quel giorno nel gruppo. */
  players: number
  points: number
  /** La giornata è chiusa: piazzamento e punti non cambiano più. */
  decided: boolean
  /** Partita a tempo abbandonata: sfida persa, zero punti. */
  forfeit: boolean
}

export type ProfilePodiumDto = { groupId: string; groupName: string; season: string; position: number; points: number }

export type ProfileDto = {
  /** La serie più lunga di giorni di fila con almeno una partita. */
  streak: number
  /** I giorni di fila in corso, fino a oggi o a ieri: 0 se la serie si è interrotta. */
  streakNow: number
  played: number
  /** Giornate vinte, a sfida chiusa e con almeno un amico in gara. */
  wins: number
  perfect: number
  seasonWins: number
  /** Il record di ogni gioco. */
  games: ProfileGameDto[]
  /** I podi di fine stagione, dal più recente. */
  podiums: ProfilePodiumDto[]
  /** Le ultime partite, dalla più recente. */
  history: ProfilePlayDto[]
}

/** Il profilo di un amico: solo partite e podi dei gruppi in comune con chi guarda. */
export type FriendProfileDto = ProfileDto & { player: PlayerDto; sharedGroups: number }

export type GroupNotificationsDto = { id: string; name: string; color: GroupColor; open: boolean; reminder: boolean }

export type NotificationSettingsDto = {
  /** La chiave pubblica del server per iscrivere il telefono; null se le notifiche non sono configurate. */
  publicKey: string | null
  quiet: QuietHours | null
  groups: GroupNotificationsDto[]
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
  | 'PRACTICE_USED'
  | 'CHALLENGE_CLOSED'
  | 'INVALID_MOVE'
  | 'TIMED_GAME'
  | 'NOT_TIMED'
  | 'NO_ROUND'
  | 'RATE_LIMITED'
  | 'INTERNAL'

export type ApiErrorDto = { error: { code: ApiErrorCode; message: string } }
