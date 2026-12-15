import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import type { GroupSummaryDto, MemberInput, SeasonChoice, TodayDto } from '../../shared/api.ts'
import { groupsApi, invitesApi, meApi, playApi, sessionApi } from './endpoints.ts'
import { ApiError } from './http.ts'
import { keys } from './keys.ts'
import { retryDelay, retryWhenOffline } from './retry.ts'

/** Ogni quanto controllare se gli amici hanno giocato. Con l'app in secondo piano si ferma da solo. */
const LIVE_MS = 10_000

/**
 * Membri, risultati e classifica di un gruppo si aggiornano sempre insieme:
 * tutte le sue richieste stanno sotto ['groups', id], più l'elenco dei gruppi.
 */
const refreshGroup = (client: QueryClient, id: string, skipToday = false) =>
  Promise.all([
    client.invalidateQueries({
      queryKey: keys.group(id),
      // La mappa di un giorno non cambia mai; Oggi a volte è appena arrivato.
      predicate: ({ queryKey: [, , kind, , results] }) => !(kind === 'challenge' && !results) && !(skipToday && kind === 'today'),
    }),
    client.invalidateQueries({ queryKey: keys.groups, exact: true }),
  ])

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
      void refreshGroup(client, id)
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
    onSuccess: () => refreshGroup(client, id),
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

/** Cosa cambia quando qualcuno entra, esce o gioca. */
const changesOf = (today: TodayDto) => [today.date, today.closed, ...today.memberIds, '|', ...today.playedIds].join()

/**
 * Tiene il gruppo aperto allineato. Basta la richiesta di Oggi, che arriva ogni 10 secondi:
 * se qualcuno è entrato, uscito o ha giocato, si ricaricano insieme membri, risultati e classifica.
 * A mezzanotte del fuso del gruppo (l'ora la dà il server) si passa alla sfida nuova.
 */
export function useGroupSync(id: string) {
  const client = useQueryClient()
  const { data: today } = useToday(id)
  const changes = today && changesOf(today)
  const seen = useRef(changes)
  useEffect(() => {
    // La prima volta i dati sono appena arrivati tutti: si ricarica solo quando qualcosa cambia.
    if (changes === undefined || seen.current === changes) return
    const first = seen.current === undefined
    seen.current = changes
    if (!first) void refreshGroup(client, id, true)
  }, [client, id, changes])

  const closesAt = today?.closesAt
  useEffect(() => {
    if (closesAt === undefined) return
    // Un secondo di margine: l'orologio del telefono può essere un po' avanti o indietro.
    const wait = Math.min(Math.max(closesAt - Date.now() + 1000, 0), 2 ** 31 - 1)
    const timer = setTimeout(() => void refreshGroup(client, id), wait)
    return () => clearTimeout(timer)
  }, [client, id, closesAt])
}

/** La mappa di un giorno non cambia mai: basta scaricarla una volta. */
export const useChallenge = (id: string, day: string) =>
  useQuery({ queryKey: keys.challenge(id, day), queryFn: () => playApi.challenge(id, day), staleTime: Infinity })

/** Si aggiornano con useGroupSync quando qualcuno gioca. */
export const useChallengeResults = (id: string, day: string, enabled = true) =>
  useQuery({ queryKey: keys.results(id, day), queryFn: () => playApi.results(id, day), enabled })

export function useSubmitMove(id: string, day: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (move: unknown) => playApi.submit(id, day, move),
    // Se la rete cade durante l'invio si riprova da soli: vedi retry.ts.
    retry: retryWhenOffline,
    retryDelay,
    onSuccess: (results) => {
      client.setQueryData(keys.results(id, day), results)
      void refreshGroup(client, id)
    },
  })
}

/** Si aggiorna con useGroupSync quando qualcuno gioca. */
export const useLeaderboard = (id: string, season: SeasonChoice) =>
  useQuery({ queryKey: keys.leaderboard(id, season), queryFn: () => playApi.leaderboard(id, season) })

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
