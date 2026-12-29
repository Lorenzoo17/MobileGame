import { Navigate, Route, Routes } from 'react-router'
import { LoginPage } from './features/auth/LoginPage.tsx'
import { RequireUser } from './features/auth/RequireUser.tsx'
import { CharacterPage } from './features/groups/CharacterPage.tsx'
import { CreateGroupPage } from './features/groups/CreateGroupPage.tsx'
import { GroupLayout } from './features/groups/GroupLayout.tsx'
import { GroupTabs } from './features/groups/GroupTabs.tsx'
import { HomePage } from './features/groups/HomePage.tsx'
import { InvitePage } from './features/groups/InvitePage.tsx'
import { JoinPage } from './features/groups/JoinPage.tsx'
import { ManageGroupPage } from './features/groups/ManageGroupPage.tsx'
import { ManageMembersPage } from './features/groups/ManageMembersPage.tsx'
import { MembersPage } from './features/groups/MembersPage.tsx'
import { LeaderboardPage } from './features/leaderboard/LeaderboardPage.tsx'
import { PlayPage } from './features/play/PlayPage.tsx'
import { GamesLabGamePage, GamesLabPage } from './features/play/GamesLabPage.tsx'
import { PracticePage } from './features/play/PracticePage.tsx'
import { ProfilePage } from './features/profile/ProfilePage.tsx'
import { ResultsPage } from './features/play/ResultsPage.tsx'
import { TodayPage } from './features/play/TodayPage.tsx'
import { SettingsPage } from './features/settings/SettingsPage.tsx'
import { FriendProfilePage } from './features/profile/FriendProfilePage.tsx'
import { WelcomeAgain } from './features/onboarding/WelcomeAgain.tsx'
import { useScrollToTop } from './lib/useScrollToTop.ts'

export function App() {
  useScrollToTop()

  return (
    <Routes>
      <Route path="/accedi" element={<LoginPage />} />
      <Route element={<RequireUser />}>
        <Route index element={<HomePage />} />
        <Route path="/impostazioni" element={<SettingsPage />} />
        {/* Solo per lo sviluppo: la sala prove dei giochi. */}
        <Route path="/sala-prove" element={<GamesLabPage />} />
        <Route path="/sala-prove/:gameId" element={<GamesLabGamePage />} />
        <Route path="/profilo" element={<ProfilePage />} />
        <Route path="/personaggio" element={<CharacterPage />} />
        <Route path="/benvenuto" element={<WelcomeAgain />} />
        <Route path="/gruppi/nuovo" element={<CreateGroupPage />} />
        <Route path="/invito" element={<JoinPage />} />
        <Route path="/invito/:code" element={<InvitePage />} />
        <Route path="/gruppi/:groupId" element={<GroupLayout />}>
          <Route element={<GroupTabs />}>
            <Route index element={<TodayPage />} />
            <Route path="classifica" element={<LeaderboardPage />} />
            <Route path="amici" element={<MembersPage />} />
          </Route>
          <Route path="amici/:userId" element={<FriendProfilePage />} />
          <Route path="profilo" element={<ProfilePage />} />
          <Route path="impostazioni" element={<SettingsPage />} />
          <Route path="bancone" element={<ManageGroupPage />} />
          <Route path="membri" element={<ManageMembersPage />} />
          <Route path="personaggio" element={<CharacterPage />} />
          <Route path="prova" element={<PracticePage />} />
          <Route path="sfide/:day" element={<ResultsPage />} />
          <Route path="sfide/:day/gioca" element={<PlayPage />} />
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
