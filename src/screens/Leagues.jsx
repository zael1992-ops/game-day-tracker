import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppScreen from '../components/AppScreen.jsx';
import { useSport } from '../lib/SportContext.jsx';
import { useAuth } from '../lib/AuthContext.jsx';
import {
  listLeagueTree, insertLeague, deleteLeague, insertSeason, deleteSeason, insertDivision,
  divisionLabel, WEEKDAYS, SEASON_NAMES, CATEGORIES,
} from '../lib/dataStore.js';
import { fieldWord } from '../lib/sports.js';
import { parseTimeSlots } from '../lib/dates.js';

// GM only. League -> Season -> Division setup. Divisions open their own
// screen for teams and the weekly schedule.
export default function Leagues() {
  const { isAdmin, loading: authLoading } = useAuth();
  const { sportId } = useSport();
  const [tree, setTree] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openLeague, setOpenLeague] = useState(null);
  const [newLeague, setNewLeague] = useState('');

  async function reload() {
    try {
      setTree(await listLeagueTree({ sport: sportId }));
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  }

  useEffect(() => { if (isAdmin) reload(); }, [isAdmin, sportId]);

  if (!authLoading && !isAdmin) {
    return <AppScreen title="Leagues"><p className="empty-state">Only the GM can set up leagues.</p></AppScreen>;
  }

  async function run(action) {
    setError('');
    try {
      await action();
      await reload();
    } catch (err) {
      setError(friendly(err));
    }
  }

  return (
    <AppScreen title="Leagues">
      <p className="muted small" style={{ textAlign: 'center' }}>
        Set up each league once per season. Trackers then start games from the schedule.
      </p>
      {error && <p className="error-text">{error}</p>}
      {loading && <p className="empty-state">Loading...</p>}

      {tree.map((league) => (
        openLeague !== league.id ? (
          <button key={league.id} type="button" className="team-row" onClick={() => setOpenLeague(league.id)}>
            <span className="team-row-name">{league.name}</span>
            <span className="muted small">{league.seasons.length} season{league.seasons.length === 1 ? '' : 's'}</span>
          </button>
        ) : (
          <section key={league.id} className="team-card">
            <div className="team-card-head">
              <span className="team-row-name">{league.name}</span>
              <button type="button" className="text-button" style={{ marginRight: 12 }} onClick={() => setOpenLeague(null)}>Close</button>
            </div>
            <div className="team-card-body">
              {league.seasons.length === 0 && <p className="muted small">No seasons yet. Add the current one below.</p>}
              {league.seasons.map((season) => (
                <SeasonBlock key={season.id} season={season} run={run} />
              ))}
              <AddSeason leagueId={league.id} run={run} />
              <button
                type="button"
                className="text-button text-button-danger"
                style={{ alignSelf: 'flex-start' }}
                onClick={() => {
                  if (window.confirm(`Delete ${league.name}, with all its seasons, divisions and schedules? Games already played keep their stats but lose their league label.`)) {
                    run(() => deleteLeague(league.id));
                  }
                }}
              >
                Delete league
              </button>
            </div>
          </section>
        )
      ))}

      {!loading && (
        <div className="inline-row">
          <input className="field" aria-label="New league name" placeholder="New league name, like CUM" value={newLeague} onChange={(e) => setNewLeague(e.target.value)} />
          <button
            type="button"
            className="btn btn-primary"
            disabled={!newLeague.trim()}
            onClick={() => run(async () => { await insertLeague(newLeague, sportId); setNewLeague(''); })}
          >
            Create
          </button>
        </div>
      )}
    </AppScreen>
  );
}

function SeasonBlock({ season, run }) {
  const finished = season.divisions.length > 0 && season.divisions.every((d) => d.completedAt);
  return (
    <div className="roster-edit">
      <div className="roster-head" style={{ marginTop: 0 }}>
        <strong style={{ fontSize: 18, color: 'var(--ink)' }}>{season.name} {season.year}</strong>
        <span className={`chip ${finished ? 'chip-dark' : 'chip-green'}`}>{finished ? 'Finished' : 'In progress'}</span>
      </div>
      {season.divisions.length === 0 && <p className="muted small">No divisions yet.</p>}
      {season.divisions.map((d) => (
        <Link key={d.id} to={`/divisions/${d.id}`} className="roster-row" style={{ textDecoration: 'none', color: 'inherit' }}>
          <span style={{ display: 'flex', flexDirection: 'column', padding: '8px 0', minWidth: 0 }}>
            <strong style={{ color: 'var(--ink)' }}>{divisionLabel(d)}</strong>
            <span className="muted small">
              {d.completedAt ? `Finished · Champion: ${d.championName || 'not set'}` : `${d.timeSlots.join(', ')}${d.field ? ` · ${d.field}` : ''}`}
            </span>
          </span>
        </Link>
      ))}
      <AddDivision seasonId={season.id} run={run} />
      <button
        type="button"
        className="text-button text-button-danger"
        style={{ alignSelf: 'flex-start', fontSize: 14 }}
        onClick={() => {
          if (window.confirm(`Delete ${season.name} ${season.year} with all its divisions and schedules?`)) run(() => deleteSeason(season.id));
        }}
      >
        Delete season
      </button>
    </div>
  );
}

// A season has no fixed dates: it starts with its first scheduled game
// and ends when every division in it is completed.
function AddSeason({ leagueId, run }) {
  const year = new Date().getFullYear();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('Winter');
  const [seasonYear, setSeasonYear] = useState(String(year));

  if (!open) return <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(true)}>Add season</button>;

  return (
    <div className="roster-edit">
      <div className="inline-row">
        <select className="field field-sm" aria-label="Season" value={name} onChange={(e) => setName(e.target.value)}>
          {SEASON_NAMES.map((n) => <option key={n}>{n}</option>)}
        </select>
        <input className="field field-sm num-field" style={{ flex: '0 0 96px' }} aria-label="Year" inputMode="numeric" value={seasonYear} onChange={(e) => setSeasonYear(e.target.value.replace(/\D/g, ''))} />
      </div>
      <p className="muted small">It starts with its first game and ends when you complete its divisions.</p>
      <div className="btn-row">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={Number(seasonYear) < 2020}
          onClick={() => run(async () => {
            await insertSeason({ leagueId, name, year: Number(seasonYear) });
            setOpen(false);
          })}
        >
          Save season
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </div>
  );
}

function AddDivision({ seasonId, run }) {
  const [open, setOpen] = useState(false);
  const [weekday, setWeekday] = useState(3);
  const [category, setCategory] = useState('Mix');
  const [level, setLevel] = useState('');
  const [slotsText, setSlotsText] = useState('');
  const [field, setField] = useState('');
  const { sportId } = useSport();
  const court = fieldWord(sportId);

  if (!open) return <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(true)}>Add division</button>;

  const slots = parseTimeSlots(slotsText);
  return (
    <div className="roster-edit">
      <div className="inline-row">
        <select className="field field-sm" aria-label="Day" value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
          {WEEKDAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
        </select>
        <select className="field field-sm" aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
      </div>
      <input className="field field-sm" aria-label="Level" placeholder="Level, like Silver" list="level-options" value={level} onChange={(e) => setLevel(e.target.value)} />
      <datalist id="level-options">
        <option value="Gold" /><option value="Silver" /><option value="Bronze" /><option value="Open" />
      </datalist>
      <input className="field field-sm" aria-label="Game times" placeholder="Game times, like 20:00, 21:00" value={slotsText} onChange={(e) => setSlotsText(e.target.value)} />
      {slotsText && <p className="muted small">{slots.length ? `Games at ${slots.join(', ')}` : 'Use times like 20:00 or 8:00pm'}</p>}
      <input className="field field-sm" aria-label={court} placeholder={`${court} (optional)`} value={field} onChange={(e) => setField(e.target.value)} />
      {level.trim() && <p className="small"><strong>{WEEKDAYS[weekday]} {category} {level.trim()}</strong></p>}
      <div className="btn-row">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={!level.trim() || slots.length === 0}
          onClick={() => run(async () => {
            await insertDivision({ seasonId, weekday, category, level, timeSlots: slots, field });
            setOpen(false);
          })}
        >
          Save division
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </div>
  );
}

export function friendly(err) {
  if (err?.code === '23505') return 'That already exists.';
  if (err?.code === '42501') return 'Only the GM can change this.';
  return err?.message || 'Something went wrong.';
}
