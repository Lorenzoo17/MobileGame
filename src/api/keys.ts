import type { SeasonChoice } from '../../shared/api.ts'

export const keys = {
  me: ['me'] as const,
  profile: ['profile'] as const,
  support: ['support'] as const,
  groups: ['groups'] as const,
  group: (id: string) => ['groups', id] as const,
  goals: (id: string) => ['groups', id, 'goals'] as const,
  friendProfile: (id: string, userId: string) => ['groups', id, 'members', userId, 'profile'] as const,
  today: (id: string) => ['groups', id, 'today'] as const,
  challenge: (id: string, day: string) => ['groups', id, 'challenge', day] as const,
  results: (id: string, day: string) => ['groups', id, 'challenge', day, 'results'] as const,
  attempt: (id: string, day: string) => ['groups', id, 'challenge', day, 'attempt'] as const,
  leaderboard: (id: string, season: SeasonChoice) => ['groups', id, 'leaderboard', season] as const,
  invite: (code: string) => ['invite', code] as const,
  notifications: ['notifications'] as const,
}
