/** Opzioni di personalizzazione del profilo, usate sia dal client sia dalla validazione del server. */

export const AVATAR_SHAPES = ['tondo', 'quadro', 'fiore', 'fantasma', 'trifoglio', 'goccia'] as const
export type AvatarShape = (typeof AVATAR_SHAPES)[number]

export const AVATAR_COLORS = ['sole', 'corallo', 'menta', 'cielo', 'rosa', 'lime', 'arancio', 'latte'] as const
export type AvatarColor = (typeof AVATAR_COLORS)[number]

export const GROUP_COLORS = ['viola', 'petrolio', 'cobalto', 'lampone', 'bosco', 'terracotta'] as const
export type GroupColor = (typeof GROUP_COLORS)[number]
