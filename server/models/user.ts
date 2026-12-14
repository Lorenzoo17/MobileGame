import type { AvatarDto } from '../../shared/api.ts'

/** L'account. L'email è privata: agli altri giocatori arriva solo il Member del gruppo. */
export type User = {
  id: string
  email: string
  avatar: AvatarDto
  createdAt: number
}
