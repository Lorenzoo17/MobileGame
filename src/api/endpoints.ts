import type { DecorationId } from '../../shared/achievements.ts'
/** Una funzione per ogni rotta del server: i componenti non conoscono gli indirizzi. */
import type {
  AttemptDto,
  ChallengeDto,
  ChallengeResultsDto,
  CreateGroupInput,
  GroupDto,
  GroupNotificationsInput,
  GroupSummaryDto,
  InviteDto,
  InvitePreviewDto,
  LeaderboardDto,
  LoginInput,
  MeDto,
  ProfileDto,
  FriendProfileDto,
  StallGoalsDto,
  SupportDto,
  MemberInput,
  NotificationSettingsDto,
  PushDeviceInput,
  QuietHours,
  ReactionEmoji,
  RequestCodeInput,
  SeasonChoice,
  TodayDto,
  UpdateGroupInput,
  UpdateProfileInput,
} from '../../shared/api.ts'
import { http } from './http.ts'

export const sessionApi = {
  requestCode: (input: RequestCodeInput) => http.post<void>('/session/code', input),
  login: (input: LoginInput) => http.post<MeDto>('/session', input),
  logout: () => http.delete('/session'),
}

export const meApi = {
  get: () => http.get<MeDto>('/me'),
  profile: () => http.get<ProfileDto>('/me/profile'),
  delete: (email: string) => http.delete('/me', { email }),
  support: () => http.get<SupportDto>('/support'),
  update: (input: UpdateProfileInput) => http.patch<MeDto>('/me', input),
  finishOnboarding: () => http.put<MeDto>('/me/onboarding'),
}

export const groupsApi = {
  list: () => http.get<GroupSummaryDto[]>('/groups'),
  create: (input: CreateGroupInput) => http.post<GroupDto>('/groups', input),
  get: (id: string) => http.get<GroupDto>(`/groups/${id}`),
  delete: (id: string) => http.delete(`/groups/${id}`),
  renameMe: (id: string, input: MemberInput) => http.patch<GroupDto>(`/groups/${id}/me`, input),
  renewInvite: (id: string) => http.post<InviteDto>(`/groups/${id}/invite`),
  update: (id: string, input: UpdateGroupInput) => http.patch<GroupDto>(`/groups/${id}`, input),
  transfer: (id: string, userId: string) => http.post<GroupDto>(`/groups/${id}/owner`, { userId }),
  removeMember: (id: string, userId: string, block = false) => http.delete(`/groups/${id}/members/${userId}${block ? '?blocca=1' : ''}`),
  unblock: (id: string, userId: string) => http.delete(`/groups/${id}/blocked/${userId}`),
  goals: (id: string) => http.get<StallGoalsDto>(`/groups/${id}/goals`),
  setDecoration: (id: string, decoration: DecorationId | null) => http.put<GroupDto>(`/groups/${id}/decoration`, { decoration }),
  profileOf: (id: string, userId: string) => http.get<FriendProfileDto>(`/groups/${id}/members/${userId}/profile`),
}

export const playApi = {
  today: (id: string) => http.get<TodayDto>(`/groups/${id}/today`),
  challenge: (id: string, day: string) => http.get<ChallengeDto>(`/groups/${id}/challenges/${day}`),
  results: (id: string, day: string) => http.get<ChallengeResultsDto>(`/groups/${id}/challenges/${day}/results`),
  submit: (id: string, day: string, move: unknown) => http.post<ChallengeResultsDto>(`/groups/${id}/challenges/${day}/results`, move),
  attempt: (id: string, day: string) => http.get<AttemptDto>(`/groups/${id}/challenges/${day}/attempt`),
  attemptNext: (id: string, day: string, number: number) =>
    http.post<AttemptDto>(`/groups/${id}/challenges/${day}/attempt/next`, { number }),
  attemptMove: (id: string, day: string, move: unknown) => http.post<AttemptDto>(`/groups/${id}/challenges/${day}/attempt/move`, { move }),
  startPractice: (id: string) => http.post<void>(`/groups/${id}/practice`),
  leaderboard: (id: string, season: SeasonChoice) => http.get<LeaderboardDto>(`/groups/${id}/leaderboard?season=${season}`),
}

export const socialApi = {
  react: (id: string, day: string, userId: string, emoji: ReactionEmoji | null) =>
    emoji
      ? http.put(`/groups/${id}/challenges/${day}/reactions/${userId}`, { emoji })
      : http.delete(`/groups/${id}/challenges/${day}/reactions/${userId}`),
}

export const notificationsApi = {
  settings: () => http.get<NotificationSettingsDto>('/notifications'),
  setQuiet: (quiet: QuietHours | null) => http.patch<NotificationSettingsDto>('/notifications', { quiet }),
  setGroup: (id: string, change: GroupNotificationsInput) => http.patch<NotificationSettingsDto>(`/notifications/groups/${id}`, change),
  addDevice: (device: PushDeviceInput) => http.put('/notifications/devices', device),
  removeDevice: (endpoint: string) => http.delete('/notifications/devices', { endpoint }),
}

export const invitesApi = {
  preview: (code: string) => http.get<InvitePreviewDto>(`/invites/${encodeURIComponent(code)}`),
  accept: (code: string, input: MemberInput) => http.post<GroupDto>(`/invites/${encodeURIComponent(code)}/accept`, input),
}
