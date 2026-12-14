import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { FerryMove, GroupSummaryDto, MemberInput, SeasonChoice } from '../../shared/api.ts'
import { groupsApi, invitesApi, meApi, playApi, sessionApi } from './endpoints.ts'
import { ApiError } from './http.ts'
import { keys } from './keys.ts'

/** Ogni quanto controllare se gli amici hanno giocato. Con l'app in secondo piano si ferma da solo. */
const LIVE_MS = 10_000

// ---------- Utente ----------

/** null = nessuno ha fatto l'accesso. */
export const useMe = () =>
  useQuery({
    queryKey: keys.me,
    queryFn: () =>
      meApi.get().catch((error: unknown) => {
        if (error instanceof ApiError && error.code === 'UNAUTHENTICATED') return null
        throw error
      }),
    staleTime: 60_000,
  })

export const useRequestCode = () => useMutation({ mutationFn: sessionApi.requestCode })

export function useLogin() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: sessionApi.login,
    onSuccess: (me) => {
      client.removeQueries({ predicate: (q) => q.queryKey[0] !== keys.me[0] }) // via i dati di chi c'era prima
      client.setQueryData(keys.me, me)
    },
  })
}

export function useLogout() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: sessionApi.logout,
    onSuccess: () => {
      client.setQueryData(keys.me, null)
      client.removeQueries({ queryKey: keys.groups })
    },
  })
}

export function useUpdateProfile() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: meApi.update,
    onSuccess: (me) => {
      client.setQueryData(keys.me, me)
      return client.invalidateQueries({ queryKey: keys.groups })
    },
  })
}

// ---------- Gruppi ----------

export const useGroups = () =>
  useQuery({ queryKey: keys.groups, queryFn: groupsApi.list, refetchInterval: LIVE_MS })

export const useGroup = (id: string) => useQuery({ queryKey: keys.group(id), queryFn: () => groupsApi.get(id) })

/** Nome e colore già visti nell'elenco, per mostrare subito la testata mentre il resto si carica. */
export const useKnownGroup = (id: string) =>
  useQueryClient().getQueryData<GroupSummaryDto[]>(keys.groups)?.find((group) => group.id === id)

export function useCreateGroup() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: groupsApi.create,
    onSuccess: (group) => {
      client.setQueryData(keys.group(group.id), group)
      void client.invalidateQueries({ queryKey: keys.groups, exact: true })
      void client.invalidateQueries({ queryKey: keys.me })
    },
  })
}

/** Il nome compare ovunque nel gruppo: dopo il cambio si ricaricano anche classifica e risultati. */
export function useRenameMe(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (input: MemberInput) => groupsApi.renameMe(id, input),
    onSuccess: (group) => {
      client.setQueryData(keys.group(id), group)
      void client.invalidateQueries({ queryKey: keys.groups })
      void client.invalidateQueries({ queryKey: keys.me })
    },
  })
}

/** Chi esce o elimina non può più leggere il gruppo: lo togliamo dalla memoria invece di ricaricarlo. */
export function useLeaveGroup(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (action: { type: 'delete' } | { type: 'leave'; userId: string }) =>
      action.type === 'delete' ? groupsApi.delete(id) : groupsApi.removeMember(id, action.userId),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.groups, exact: true }),
  })
}

export function useRemoveMember(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (userId: string) => groupsApi.removeMember(id, userId),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.groups }),
  })
}

export function useRenewInvite(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: () => groupsApi.renewInvite(id),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.group(id), exact: true }),
  })
}

// ---------- Gioco ----------

export const useToday = (id: string) =>
  useQuery({ queryKey: keys.today(id), queryFn: () => playApi.today(id), refetchInterval: LIVE_MS })

/** La mappa di un giorno non cambia mai: basta scaricarla una volta. */
export const useChallenge = (id: string, day: string) =>
  useQuery({ queryKey: keys.challenge(id, day), queryFn: () => playApi.challenge(id, day), staleTime: Infinity })

export const useChallengeResults = (id: string, day: string) =>
  useQuery({
    queryKey: keys.results(id, day),
    queryFn: () => playApi.results(id, day),
    refetchInterval: (query) => (query.state.data?.closed ? false : LIVE_MS),
  })

export function useSubmitMove(id: string, day: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (move: FerryMove) => playApi.submit(id, day, move),
    onSuccess: (results) => {
      client.setQueryData(keys.results(id, day), results)
      void client.invalidateQueries({ queryKey: keys.groups, exact: true })
      void client.invalidateQueries({ queryKey: keys.today(id) })
      void client.invalidateQueries({ queryKey: keys.leaderboard(id, 'current') })
    },
  })
}

export const useLeaderboard = (id: string, season: SeasonChoice) =>
  useQuery({
    queryKey: keys.leaderboard(id, season),
    queryFn: () => playApi.leaderboard(id, season),
    refetchInterval: season === 'current' ? LIVE_MS : false,
  })

// ---------- Inviti ----------

export const useInvite = (code: string) =>
  useQuery({ queryKey: keys.invite(code), queryFn: () => invitesApi.preview(code), staleTime: 0 })

export function useAcceptInvite() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ code, ...input }: MemberInput & { code: string }) => invitesApi.accept(code, input),
    onSuccess: (group) => {
      client.setQueryData(keys.group(group.id), group)
      void client.invalidateQueries({ queryKey: keys.groups, exact: true })
      void client.invalidateQueries({ queryKey: keys.me })
    },
  })
}
