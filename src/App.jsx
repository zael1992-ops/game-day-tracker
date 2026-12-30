import { HashRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from './lib/AuthContext.jsx';
import { SportProvider } from './lib/SportContext.jsx';
import RequireSport from './components/RequireSport.jsx';
import ProtectedRoute from './components/ProtectedRoute.jsx';
import Welcome from './screens/Welcome.jsx';
import SignUp from './screens/SignUp.jsx';
import LogIn from './screens/LogIn.jsx';
import ChooseSport from './screens/ChooseSport.jsx';
import Home from './screens/Home.jsx';
import ManageTeams from './screens/ManageTeams.jsx';
import NewGame from './screens/NewGame.jsx';
import LiveHub from './screens/LiveHub.jsx';
import Summary from './screens/Summary.jsx';
import Stats from './screens/Stats.jsx';
import ActiveGames from './screens/ActiveGames.jsx';
import PendingReviews from './screens/PendingReviews.jsx';
import GuestGame from './screens/GuestGame.jsx';
import Watch from './screens/Watch.jsx';
import ForgotPassword from './screens/ForgotPassword.jsx';
import RecentlyDeleted from './screens/RecentlyDeleted.jsx';
import Leagues from './screens/Leagues.jsx';
import Division from './screens/Division.jsx';
import TodaysGames from './screens/TodaysGames.jsx';
import LiveNow from './screens/LiveNow.jsx';
import './styles/tokens.css';

// HashRouter is used so this can be hosted as a plain static build (no
// server-side rewrite rules needed). Swap to BrowserRouter later if you
// want clean URLs and your host supports rewriting all paths to index.html.
export default function App() {
  return (
    <AuthProvider>
      <SportProvider>
        <HashRouter>
          <Routes>
            <Route path="/" element={<Welcome />} />
            <Route path="/signup" element={<SignUp />} />
            <Route path="/login" element={<LogIn />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/guest/new" element={<RequireSport><GuestGame /></RequireSport>} />
            <Route path="/watch/:token" element={<Watch />} />

            <Route path="/sport" element={<ChooseSport />} />

            {/* RequireSport: screens that show one sport at a time. The rest
                either cover every sport or use the game's own sport. */}
            <Route path="/home" element={<ProtectedRoute><RequireSport><Home /></RequireSport></ProtectedRoute>} />
            <Route path="/teams" element={<ProtectedRoute><RequireSport><ManageTeams /></RequireSport></ProtectedRoute>} />
            <Route path="/game/new" element={<ProtectedRoute><RequireSport><NewGame /></RequireSport></ProtectedRoute>} />
            <Route path="/game/:gameId/live" element={<ProtectedRoute><LiveHub /></ProtectedRoute>} />
            <Route path="/game/:gameId/summary" element={<ProtectedRoute><Summary /></ProtectedRoute>} />
            <Route path="/stats" element={<ProtectedRoute><RequireSport><Stats /></RequireSport></ProtectedRoute>} />
            <Route path="/games/active" element={<ProtectedRoute><ActiveGames /></ProtectedRoute>} />
            <Route path="/games/pending" element={<ProtectedRoute><PendingReviews /></ProtectedRoute>} />
            <Route path="/games/today" element={<ProtectedRoute><RequireSport><TodaysGames /></RequireSport></ProtectedRoute>} />
            <Route path="/live" element={<ProtectedRoute><LiveNow /></ProtectedRoute>} />
            <Route path="/leagues" element={<ProtectedRoute><RequireSport><Leagues /></RequireSport></ProtectedRoute>} />
            <Route path="/divisions/:divisionId" element={<ProtectedRoute><Division /></ProtectedRoute>} />
            <Route path="/deleted" element={<ProtectedRoute><RecentlyDeleted /></ProtectedRoute>} />
          </Routes>
        </HashRouter>
      </SportProvider>
    </AuthProvider>
  );
}
