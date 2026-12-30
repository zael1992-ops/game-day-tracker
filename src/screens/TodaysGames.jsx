import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import AppScreen from '../components/AppScreen.jsx';
import GameCard from '../components/GameCard.jsx';
import { useSport } from '../lib/SportContext.jsx';
import { listFixturesBetween, startFixtureGame, STAGES } from '../lib/dataStore.js';
import { addDays, parseDateStr, toDateStr, formatDay, formatTime } from '../lib/dates.js';

const BLOCKED = {
  postponed: 'Postponed',
  cancelled: 'Cancelled',
  forfeit_a: 'Forfeit',
  forfeit_b: 'Forfeit',
};

// League games for one day. Tap Start and the game opens with the teams,
// league, division and kickoff already filled in. Only one person can
// track each fixture; everyone else sees it as already being tracked.
export default function TodaysGames() {
  const navigate = useNavigate();
  const { sportId } = useSport();
  const [day, setDay] = useState(toDateStr(new Date()));
  const [fixtures, setFixtures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(null);

  async function load(d) {
    setLoading(true);
    setError('');
    try {
      const from = parseDateStr(d);
      const to = parseDateStr(addDays(d, 1));
      setFixtures(await listFixturesBetween(from, to, { sport: sportId }));
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  }

  useEffect(() => { load(day); }, [day, sportId]);

  async function start(f) {
    setStarting(f.id);
    setError('');
    try {
      const game = await startFixtureGame(f);
      navigate(`/game/${game.id}/live`);
    } catch (err) {
      setError(err.message);
      setStarting(null);
      load(day);
    }
  }

  const today = toDateStr(new Date());
  const groups = {};
  for (const f of fixtures) (groups[`${f.leagueName} · ${f.divisionLabel}`] ||= []).push(f);

  return (
    <AppScreen title={day === today ? "Today's Games" : 'League Games'}>
      <div className="day-switch">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDay(addDays(day, -1))} aria-label="Previous day">‹</button>
        <strong>{day === today ? `Today, ${formatDay(day)}` : formatDay(day)}</strong>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDay(addDays(day, 1))} aria-label="Next day">›</button>
      </div>
      {error && <p className="error-text">{error}</p>}
      {loading && <p className="empty-state">Loading...</p>}
      {!loading && fixtures.length === 0 && (
        <p className="empty-state">No league games scheduled{day === today ? ' today' : ' this day'}. Friendlies start from New Game.</p>
      )}

      {Object.entries(groups).map(([label, list]) => (
        <section key={label} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 className="section-title">{label}</h2>
          {list.map((f) => {
            const blocked = BLOCKED[f.status];
            const live = f.gameStatus === 'active';
            const done = f.gameId && !live;
            return (
              <GameCard
                key={f.id}
                nameA={f.teamAName}
                nameB={f.teamBName}
                logoA={f.teamALogo}
                logoB={f.teamBLogo}
                scoreA={f.gameScoreA ?? 0}
                scoreB={f.gameScoreB ?? 0}
                scoreText={done ? undefined : 'vs'}
                caption={`${formatTime(f.kickoffAt)}${f.field ? ` · ${f.field}` : ''} · ${f.stage === 'regular' ? `Week ${f.week}` : STAGES[f.stage]}`}
              >
                {blocked && <span className="chip chip-dark" style={{ alignSelf: 'center' }}>{blocked}</span>}
                {!blocked && !f.gameId && (
                  <button type="button" className="btn btn-primary btn-sm" disabled={starting === f.id} onClick={() => start(f)}>
                    {starting === f.id ? 'Starting...' : 'Start game'}
                  </button>
                )}
                {live && <span className="chip chip-red" style={{ alignSelf: 'center' }}>Already being tracked</span>}
                {done && (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate(`/game/${f.gameId}/summary`)}>
                    View result
                  </button>
                )}
              </GameCard>
            );
          })}
        </section>
      ))}
    </AppScreen>
  );
}
