import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppScreen from '../components/AppScreen.jsx';
import SportTag from '../components/SportTag.jsx';
import GameCard from '../components/GameCard.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useAuth } from '../lib/AuthContext.jsx';
import { gameScore } from '../lib/scoring.js';
import { startWord } from '../lib/sports.js';
import { formatKickoff } from '../lib/kickoff.js';
import {
  listActiveGames, listTeams, listPlaysForGames, lastPlayTimes, listLeagueTree, divisionIndex,
  updateGameStatus, abandonGame,
} from '../lib/dataStore.js';

// A game with no play logged for this long probably wasn't ended.
const STALE_MS = 2 * 60 * 60 * 1000;

// GM only. Every game being tracked right now, by anyone, grouped by
// league division, with friendlies at the end. Open one to watch or take
// over, or close games nobody ended.
export default function LiveNow() {
  const navigate = useNavigate();
  const { isAdmin, loading: authLoading } = useAuth();
  const [games, setGames] = useState([]);
  const [teams, setTeams] = useState([]);
  const [scores, setScores] = useState({});
  const [lastPlay, setLastPlay] = useState({});
  const [divisions, setDivisions] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(null); // { kind: 'end' | 'abandon', game }

  async function load() {
    try {
      const [g, t, tree] = await Promise.all([listActiveGames(), listTeams({ includeDeleted: true }), listLeagueTree()]);
      const ids = g.map((x) => x.id);
      const [plays, last] = await Promise.all([listPlaysForGames(ids), lastPlayTimes(ids)]);
      const sc = {};
      for (const game of g) sc[game.id] = gameScore(game, plays.filter((p) => p.gameId === game.id));
      setGames(g);
      setTeams(t);
      setScores(sc);
      setLastPlay(last);
      setDivisions(divisionIndex(tree));
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  }

  useEffect(() => {
    if (!isAdmin) return undefined;
    load();
    const timer = setInterval(load, 30000);
    return () => clearInterval(timer);
  }, [isAdmin]);

  if (!authLoading && !isAdmin) {
    return <AppScreen title="Live Now"><p className="empty-state">Only the GM can see this.</p></AppScreen>;
  }

  const name = (g, side) => {
    const id = side === 'A' ? g.teamAId : g.teamBId;
    return teams.find((t) => t.id === id)?.name || (side === 'A' ? g.teamAName : g.teamBName) || (side === 'A' ? 'Team 1' : 'Team 2');
  };

  const groups = {};
  for (const g of games) {
    const d = divisions[g.divisionId];
    const key = d ? `${d.league} · ${d.label}` : 'Friendlies';
    (groups[key] ||= []).push(g);
  }
  const keys = Object.keys(groups).sort((a, b) => (a === 'Friendlies') - (b === 'Friendlies') || a.localeCompare(b));

  function activity(g) {
    const last = lastPlay[g.id];
    const ref = new Date(last || g.kickoffAt).getTime();
    const mins = Math.max(0, Math.round((Date.now() - ref) / 60000));
    const ago = mins < 60 ? `${mins} min ago` : `${Math.floor(mins / 60)} h ${mins % 60} min ago`;
    return { stale: Date.now() - ref > STALE_MS, text: last ? `Last play ${ago}` : `No plays yet, ${startWord(g.sport).toLowerCase()} ${ago}` };
  }

  async function doConfirm() {
    const { kind, game } = confirm;
    setConfirm(null);
    setError('');
    try {
      if (kind === 'end') {
        const s = scores[game.id] || { A: 0, B: 0 };
        await updateGameStatus(game.id, 'pending_confirmation', s.A, s.B, s.setScores);
      } else {
        await abandonGame(game.id);
      }
      setGames((prev) => prev.filter((x) => x.id !== game.id));
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <AppScreen title="Live Now">
      <p className="muted small" style={{ textAlign: 'center' }}>Every game being tracked right now. Updates every 30 seconds. Only you can see this.</p>
      {error && <p className="error-text">{error}</p>}
      {loading && <p className="empty-state">Loading...</p>}
      {!loading && games.length === 0 && <p className="empty-state">No games in progress.</p>}

      {keys.map((key) => (
        <section key={key} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 className="section-title">{key}</h2>
          {groups[key].map((g) => {
            const a = activity(g);
            const s = scores[g.id] || { A: 0, B: 0 };
            return (
              <GameCard
                key={g.id}
                nameA={name(g, 'A')}
                nameB={name(g, 'B')}
                scoreA={s.A}
                scoreB={s.B}
                caption={`${startWord(g.sport)} ${formatKickoff(g.kickoffAt)}`}
              >
                {s.detail && <strong className="set-line">{s.detail}</strong>}
                <SportTag sport={g.sport} />
                <span className={a.stale ? 'stale-note' : 'muted small'} style={{ textAlign: 'center' }}>
                  {a.stale ? `Probably not ended. ${a.text}.` : a.text}
                </span>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate(`/game/${g.id}/live`)}>Open game</button>
                <div className="btn-row">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setConfirm({ kind: 'end', game: g })}>End for review</button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={() => setConfirm({ kind: 'abandon', game: g })}>Abandon</button>
                </div>
              </GameCard>
            );
          })}
        </section>
      ))}

      {confirm && (
        <ConfirmDialog
          title={confirm.kind === 'end' ? 'End This Game?' : 'Abandon This Game?'}
          message={
            confirm.kind === 'end'
              ? `${name(confirm.game, 'A')} ${(scores[confirm.game.id] || { A: 0 }).A} - ${(scores[confirm.game.id] || { B: 0 }).B} ${name(confirm.game, 'B')}. It goes to review with this score, as if the tracker had ended it.`
              : `${name(confirm.game, 'A')} vs ${name(confirm.game, 'B')} stops and its stats won't count.`
          }
          confirmLabel={confirm.kind === 'end' ? 'End game' : 'Abandon'}
          danger={confirm.kind !== 'end'}
          onConfirm={doConfirm}
          onCancel={() => setConfirm(null)}
        />
      )}
    </AppScreen>
  );
}
