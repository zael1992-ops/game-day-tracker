import { useEffect, useState, useCallback } from 'react';
import { useParams } from 'react-router-dom';
import { getSharedGame } from '../lib/dataStore.js';
import GamePlays from '../components/GamePlays.jsx';
import GameHeader from '../components/GameHeader.jsx';
import ScoreBox from '../components/ScoreBox.jsx';
import GameStats from '../components/GameStats.jsx';
import { gameRows, gameScore } from '../lib/scoring.js';
import { setsLine } from '../lib/volleyball.js';
import { formatKickoff } from '../lib/kickoff.js';

// Public, read-only spectator view. No login: everything comes through the
// get_shared_game() function (supabase/live_sharing.sql), which only answers
// for games whose owner turned sharing on.
//
// Updates by checking every few seconds while the game is live. Checking
// pauses when the tab is in the background and stops once the game ends.
const REFRESH_MS = 5000;

export default function Watch() {
  const { token } = useParams();
  const [game, setGame] = useState(null);
  const [state, setState] = useState('loading'); // loading | ready | unavailable | error
  const [lastUpdated, setLastUpdated] = useState(null);

  const load = useCallback(async () => {
    try {
      const data = await getSharedGame(token);
      if (!data) {
        setState('unavailable');
        return;
      }
      setGame(data);
      setLastUpdated(new Date());
      setState('ready');
    } catch {
      // Keep showing the last good data if a refresh fails mid-game.
      setState((prev) => (prev === 'ready' ? 'ready' : 'error'));
    }
  }, [token]);

  const isLive = game?.status === 'active';

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (state !== 'ready' || !isLive) return undefined;
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') load();
    }, REFRESH_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') load();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [state, isLive, load]);

  if (state === 'loading') {
    return (
      <div className="screen-light">
        <GameHeader />
        <p className="empty-state">Loading game...</p>
      </div>
    );
  }

  if (state === 'unavailable' || state === 'error') {
    return (
      <div className="screen-light">
        <GameHeader />
        <main className="page" style={{ textAlign: 'center', paddingTop: 48 }}>
          <h1 className="page-title">{state === 'error' ? 'Couldn\'t Load This Game' : 'This Game Isn\'t Being Shared'}</h1>
          <p className="muted">
            {state === 'error'
              ? 'Check your connection and try again.'
              : 'The link may have been turned off, or the game is no longer available.'}
          </p>
          {state === 'error' && <button type="button" className="btn btn-primary" onClick={load}>Try Again</button>}
        </main>
      </div>
    );
  }

  const { A: scoreA, B: scoreB, setScores, detail } = gameScore(game, game.plays);
  const sets = setScores?.length ? setsLine(setScores, game.format) : '';
  const kickoff = game.kickoffAt || game.createdAt;
  const tallyA = isLive ? [] : gameRows(game.sport, game.plays, 'A');
  const tallyB = isLive ? [] : gameRows(game.sport, game.plays, 'B');

  return (
    <div className="screen-light">
      <GameHeader />
      <main className="page">
        <ScoreBox nameA={game.teamAName} nameB={game.teamBName} scoreA={scoreA} scoreB={scoreB} logoA={game.teamALogo} logoB={game.teamBLogo}>
          {isLive && detail && <strong className="set-line">{detail}</strong>}
          {sets && <strong className="set-line">{sets}</strong>}
          {kickoff && <span>{formatKickoff(kickoff)}</span>}
          <span className={`chip ${isLive ? 'chip-red' : 'chip-dark'}`}>{isLive ? 'LIVE' : 'FINAL'}</span>
        </ScoreBox>

        {!isLive && (
          <>
            <h2 className="section-title">Stat Sheet</h2>
            <GameStats sport={game.sport} nameA={game.teamAName} nameB={game.teamBName} rowsA={tallyA} rowsB={tallyB} />
          </>
        )}

        {isLive && lastUpdated && (
          <p className="muted small" style={{ textAlign: 'center' }}>
            Updates automatically. Last checked {lastUpdated.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}
          </p>
        )}

        <h2 className="section-title">Play by Play</h2>
        <GamePlays sport={game.sport} format={game.format} plays={game.plays} teamAName={game.teamAName} teamBName={game.teamBName} />
      </main>
    </div>
  );
}
