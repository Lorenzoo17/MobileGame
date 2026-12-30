import '@fontsource-variable/gabarito'
import { QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { queryClient } from './api/queryClient.ts'
import { App } from './App.tsx'
import { startAudio } from './audio/engine.ts'
// Prima del primo disegno: decide se il movimento è ridotto.
import './lib/calm.ts'
import { navDirection } from './lib/navDirection.ts'
import './styles/global.css'

// Le rotte stanno in App. Questo router serve per poter fermare l'uscita da una partita (LeaveGuard).
const router = createBrowserRouter([{ path: '*', Component: App }])

// Dice ai fogli di stile da che parte entra la schermata nuova. Con il gesto «indietro» il telefono la anima già da solo.
let path = router.state.location.pathname
router.subscribe(({ location, historyAction }) => {
  if (location.pathname === path) return
  document.documentElement.dataset.nav = historyAction === 'POP' ? 'none' : navDirection(path, location.pathname)
  path = location.pathname
})

startAudio()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>,
)
