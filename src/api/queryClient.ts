import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { ApiError } from './http.ts'
import { keys } from './keys.ts'

/** Se la sessione scade, dimentichiamo l'utente: le pagine private riportano da sole all'accesso. */
const onError = (error: Error) => {
  if (error instanceof ApiError && error.code === 'UNAUTHENTICATED') queryClient.setQueryData(keys.me, null)
}

export const queryClient: QueryClient = new QueryClient({
  queryCache: new QueryCache({ onError }),
  mutationCache: new MutationCache({ onError }),
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      // Riprovare ha senso solo se manca la rete, non se il server ha detto di no.
      retry: (count, error) => count < 2 && error instanceof ApiError && error.code === 'OFFLINE',
    },
  },
})
