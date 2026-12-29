import type { FriendProfileDto, ProfileDto } from '../../shared/api.ts'
import { dayPoints } from '../../shared/season.ts'
import type { Context } from '../context.ts'
import { notFound } from '../lib/errors.ts'
import { addDays, dayIn } from '../lib/season.ts'
import { createMembership } from './membership.ts'

/** Quante partite recenti mostra lo storico. */
export const HISTORY_SIZE = 30

/**
 * Il profilo di una persona: il proprio da tutti i gruppi, quello di un amico solo dai gruppi in comune,
 * così nessuno vede nomi o risultati di gruppi in cui non è. Somme e piazzamenti li calcola il database:
 * qui arrivano solo una riga per gioco e le ultime partite, anche dopo anni di gioco.
 */
export function createProfileService({ daos, games, clock }: Context) {
  const { profile, groups } = daos
  const { requireMember } = createMembership(daos)

  const build = (userId: string, zones: { id: string; timeZone: string }[], scoped: boolean): ProfileDto => {
    const now = clock()
    const todays = Object.fromEntries(zones.map((g) => [g.id, dayIn(g.timeZone, now)]))
    const records = profile.listGames(userId, todays, scoped)
    const podiums = profile.listPodiums(userId, todays, scoped)
    // Con gruppi in fusi diversi vale il giorno più indietro: per qualcuno oggi è ancora ieri.
    const firstToday = Object.values(todays).sort()[0] ?? dayIn('UTC', now)
    const streaks = profile.findStreaks(userId, todays, scoped, addDays(firstToday, -1))
    const sum = (pick: (g: (typeof records)[number]) => number) => records.reduce((total, g) => total + pick(g), 0)
    return {
      streak: streaks.best,
      streakNow: streaks.now,
      played: sum((g) => g.plays),
      wins: sum((g) => g.wins),
      perfect: sum((g) => g.perfect),
      seasonWins: podiums.filter((p) => p.position === 1).length,
      // Dei giochi tolti dal catalogo non resta il record, ma le partite contano nelle somme e nello storico.
      games: records
        .filter((g) => games.find(g.gameId))
        .map((g) => ({ game: games.infoOf(g.gameId), plays: g.plays, bestScore: g.bestScore, bestAccuracy: g.bestAccuracy })),
      podiums,
      history: profile.listRecent(userId, todays, scoped, HISTORY_SIZE).map((p) => ({
        groupId: p.groupId,
        groupName: p.groupName,
        date: p.day,
        game: games.infoOf(p.gameId),
        score: p.score,
        accuracy: p.accuracy,
        position: p.position,
        players: p.players,
        points: p.forfeit ? 0 : dayPoints(p.accuracy, p.beaten, p.day),
        decided: p.decided,
        forfeit: p.forfeit,
      })),
    }
  }

  return {
    get(userId: string): ProfileDto {
      return build(userId, profile.listGroupZones(userId), false)
    },
    /** Il profilo di un amico, visto da un gruppo in cui ci siete entrambi. */
    friend(groupId: string, viewerId: string, friendId: string): FriendProfileDto {
      requireMember(groupId, viewerId)
      const player = groups.listMembers(groupId).find((m) => m.id === friendId)
      if (!player) throw notFound('Giocatore non trovato.')
      const shared = profile.listCommonGroups(viewerId, friendId)
      return { player, sharedGroups: shared.length, ...build(friendId, shared, true) }
    },
  }
}

export type ProfileService = ReturnType<typeof createProfileService>
