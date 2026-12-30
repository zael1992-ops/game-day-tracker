import { useEffect, useState } from 'react';
import AppScreen from '../components/AppScreen.jsx';
import SportTag from '../components/SportTag.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useAuth } from '../lib/AuthContext.jsx';
import { formatKickoff } from '../lib/kickoff.js';
import {
  listRecentlyDeleted,
  listTeams,
  restoreTeam,
  restoreGame,
  eraseTeam,
  eraseGame,
  eraseExpired,
  RECENTLY_DELETED_DAYS,
} from '../lib/dataStore.js';

// GM only. Teams and games anyone deleted stay here for 30 days, so a
// wrong tap can be undone. Opening the screen erases anything older.
export default function RecentlyDeleted() {
  const { user, isAdmin, loading: authLoading } = useAuth();
  const [teams, setTeams] = useState([]);
  const [games, setGames] = useState([]);
  const [allTeams, setAllTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toErase, setToErase] = useState(null); // { kind: 'team' | 'game', item }

  useEffect(() => {
    if (!isAdmin) return;
    (async () => {
      try {
        await eraseExpired();
        const [deleted, all] = await Promise.all([listRecentlyDeleted(), listTeams({ includeDeleted: true })]);
        setTeams(deleted.teams);
        setGames(deleted.games);
        setAllTeams(all);
      } catch (err) {
        setError(err.message);
      }
      setLoading(false);
    })();
  }, [isAdmin]);

  if (!authLoading && !isAdmin) {
    return (
      <AppScreen title="Recently Deleted">
        <p className="empty-state">Only the GM can see this.</p>
      </AppScreen>
    );
  }

  const teamName = (id, fallback, side) => allTeams.find((t) => t.id === id)?.name || fallback || (side === 'A' ? 'Team 1' : 'Team 2');
  const gameTitle = (g) => `${teamName(g.teamAId, g.teamAName, 'A')} ${g.scoreA ?? 0} - ${g.scoreB ?? 0} ${teamName(g.teamBId, g.teamBName, 'B')}`;

  function deletedLine(item) {
    const when = new Date(item.deletedAt);
    const daysLeft = Math.max(0, RECENTLY_DELETED_DAYS - Math.floor((Date.now() - when.getTime()) / 86400000));
    const by = item.deletedBy && user && item.deletedBy !== user.id ? ' by another account' : '';
    return `Deleted ${when.toLocaleDateString([], { month: 'short', day: 'numeric' })}${by}. Erased in ${daysLeft} day${daysLeft === 1 ? '' : 's'}.`;
  }

  async function run(action) {
    setError('');
    try {
      await action();
    } catch (err) {
      setError(err.message);
    }
  }

  async function confirmErase() {
    const { kind, item } = toErase;
    setToErase(null);
    await run(async () => {
      if (kind === 'team') {
        await eraseTeam(item.id);
        setTeams((prev) => prev.filter((x) => x.id !== item.id));
      } else {
        await eraseGame(item.id);
        setGames((prev) => prev.filter((x) => x.id !== item.id));
      }
    });
  }

  return (
    <AppScreen title="Recently Deleted">
      <p className="muted small" style={{ textAlign: 'center' }}>
        Deleted teams and games stay here for {RECENTLY_DELETED_DAYS} days. Only you can see this.
      </p>
      {error && <p className="error-text">{error}</p>}
      {loading && <p className="empty-state">Loading...</p>}

      {!loading && (
        <>
          <h2 className="section-title">Games</h2>
          {games.length === 0 && <p className="muted small">No deleted games.</p>}
          {games.map((g) => (
            <div key={g.id} className="game-card">
              <strong className="game-card-name" style={{ WebkitLineClamp: 'unset' }}>{gameTitle(g)}</strong>
              <span className="muted small">{formatKickoff(g.kickoffAt)}</span>
              <SportTag sport={g.sport} />
              <span className="muted small">{deletedLine(g)}</span>
              <div className="btn-row">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => run(async () => { await restoreGame(g.id); setGames((p) => p.filter((x) => x.id !== g.id)); })}>Restore</button>
                <button type="button" className="btn btn-danger btn-sm" onClick={() => setToErase({ kind: 'game', item: g })}>Delete forever</button>
              </div>
            </div>
          ))}

          <h2 className="section-title">Teams</h2>
          {teams.length === 0 && <p className="muted small">No deleted teams.</p>}
          {teams.map((t) => (
            <div key={t.id} className="game-card">
              <strong className="game-card-name">{t.name}</strong>
              <span className="muted small">{deletedLine(t)}</span>
              <SportTag sport={t.sport} />
              <div className="btn-row">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => run(async () => { await restoreTeam(t.id); setTeams((p) => p.filter((x) => x.id !== t.id)); })}>Restore</button>
                <button type="button" className="btn btn-danger btn-sm" onClick={() => setToErase({ kind: 'team', item: t })}>Delete forever</button>
              </div>
            </div>
          ))}
        </>
      )}

      {toErase && (
        <ConfirmDialog
          title="Delete Forever?"
          message={
            toErase.kind === 'team'
              ? `${toErase.item.name} and its whole roster will be erased. This can't be undone.`
              : `${gameTitle(toErase.item)} and all its plays will be erased. This can't be undone.`
          }
          confirmLabel="Delete forever"
          onConfirm={confirmErase}
          onCancel={() => setToErase(null)}
        />
      )}
    </AppScreen>
  );
}
