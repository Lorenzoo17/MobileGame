/** Una funzione per ogni rotta del server: i componenti non conoscono gli indirizzi. */
import type {
  ChallengeDto,
  ChallengeResultsDto,
  CreateGroupInput,
  FerryMove,
  GroupDto,
  GroupSummaryDto,
  InviteDto,
  InvitePreviewDto,
  LeaderboardDto,
  LoginInput,
  MeDto,
  MemberInput,
  RequestCodeInput,
  SeasonChoice,
  TodayDto,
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
  update: (input: UpdateProfileInput) => http.patch<MeDto>('/me', input),
}

export const groupsApi = {
  list: () => http.get<GroupSummaryDto[]>('/groups'),
  create: (input: CreateGroupInput) => http.post<GroupDto>('/groups', input),
  get: (id: string) => http.get<GroupDto>(`/groups/${id}`),
  delete: (id: string) => http.delete(`/groups/${id}`),
  renameMe: (id: string, input: MemberInput) => http.patch<GroupDto>(`/groups/${id}/me`, input),
  removeMember: (id: string, userId: string) => http.delete(`/groups/${id}/members/${userId}`),
  renewInvite: (id: string) => http.post<InviteDto>(`/groups/${id}/invite`),
}

export const playApi = {
  today: (id: string) => http.get<TodayDto>(`/groups/${id}/today`),
  challenge: (id: string, day: string) => http.get<ChallengeDto>(`/groups/${id}/challenges/${day}`),
  results: (id: string, day: string) => http.get<ChallengeResultsDto>(`/groups/${id}/challenges/${day}/results`),
  submit: (id: string, day: string, move: FerryMove) =>
    http.post<ChallengeResultsDto>(`/groups/${id}/challenges/${day}/results`, move),
  leaderboard: (id: string, season: SeasonChoice) =>
    http.get<LeaderboardDto>(`/groups/${id}/leaderboard?season=${season}`),
}

export const invitesApi = {
  preview: (code: string) => http.get<InvitePreviewDto>(`/invites/${encodeURIComponent(code)}`),
  accept: (code: string, input: MemberInput) =>
    http.post<GroupDto>(`/invites/${encodeURIComponent(code)}/accept`, input),
}
