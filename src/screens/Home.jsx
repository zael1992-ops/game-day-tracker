import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/AuthContext.jsx';
import { listActiveGames, listMyPendingGames, listFixturesBetween } from '../lib/dataStore.js';
import { addDays, parseDateStr, toDateStr } from '../lib/dates.js';
import InstallButton from '../components/InstallButton.jsx';

export default function Home() {
  const { logOut, user, isAdmin } = useAuth();
  const navigate = useNavigate();
  const [activeCount, setActiveCount] = useState(0);
  const [liveCount, setLiveCount] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [todayCount, setTodayCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    // The GM can see everyone's games; "in progress" here means the ones
    // you're tracking. Everyone's live games are under Live now.
    listActiveGames().then((g) => {
      setActiveCount(g.filter((x) => x.ownerId === user.id).length);
      setLiveCount(g.length);
    }).catch(() => {});
    listMyPendingGames().then((g) => setPendingCount(g.length)).catch(() => {});
    const today = toDateStr(new Date());
    listFixturesBetween(parseDateStr(today), parseDateStr(addDays(today, 1)))
      .then((f) => setTodayCount(f.filter((x) => !x.gameId && x.status === 'scheduled').length))
      .catch(() => {});
  }, [user]);

  async function handleLogOut() {
    await logOut();
    navigate('/');
  }

  const plural = (n) => (n === 1 ? '' : 's');

  return (
    <div className="hero-screen">
      <h1 className="hero-title">Game Day</h1>
      <p className="hero-tagline">Game Tracking App<br />Built just for you</p>

      <div className="hero-body hero-body-bottom">
        {activeCount > 0 && (
          <Link to="/games/active" className="pill pill-status">
            <strong>{activeCount} game{plural(activeCount)} in progress</strong>
            <span>Tap to resume</span>
          </Link>
        )}
        {pendingCount > 0 && (
          <Link to="/games/pending" className="pill pill-status alert">
            <strong>{pendingCount} game{plural(pendingCount)} waiting for review</strong>
            <span>Tap to review</span>
          </Link>
        )}
        {todayCount > 0 && (
          <Link to="/games/today" className="pill pill-status">
            <strong>{todayCount} league game{plural(todayCount)} today</strong>
            <span>Tap to start one</span>
          </Link>
        )}
        {isAdmin && liveCount > 0 && (
          <Link to="/live" className="pill pill-status">
            <strong>{liveCount} game{plural(liveCount)} live now</strong>
            <span>Everyone's games</span>
          </Link>
        )}
        {(activeCount > 0 || pendingCount > 0 || todayCount > 0 || (isAdmin && liveCount > 0)) && <div style={{ height: 8 }} />}
        <Link to="/game/new" className="pill pill-primary">Start New Game</Link>
        <Link to="/teams" className="pill pill-tertiary">Manage Teams</Link>
        <Link to="/stats" className="pill pill-tertiary">Statistics</Link>
        {isAdmin && <Link to="/leagues" className="pill pill-tertiary">Leagues and Schedules</Link>}
        <InstallButton />
        <div style={{ display: 'flex', justifyContent: 'center', gap: 20, marginTop: 8, flexWrap: 'wrap' }}>
          {isAdmin && <Link to="/live" className="hero-link">Live now</Link>}
          {isAdmin && <Link to="/deleted" className="hero-link">Recently deleted</Link>}
          <button type="button" onClick={handleLogOut} className="hero-link">Log out</button>
        </div>
      </div>
    </div>
  );
}
