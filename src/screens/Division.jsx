import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import AppScreen from '../components/AppScreen.jsx';
import { useAuth } from '../lib/AuthContext.jsx';
import {
  listLeagueTree, divisionIndex, listTeams, listDivisionTeamIds, setDivisionTeam,
  listFixtures, insertFixtures, updateFixture, deleteFixture, updateDivision, deleteDivision,
  completeDivision, reopenDivision, WEEKDAYS, STAGES,
} from '../lib/dataStore.js';
import { addDays, nextWeekday, combine, timeOf, toDateStr, formatDay, formatTime, weekdayOf, parseTimeSlots } from '../lib/dates.js';
import { fieldWord } from '../lib/sports.js';
import { friendly } from './Leagues.jsx';
import { useNavigate } from 'react-router-dom';

const STATUS_LABELS = {
  scheduled: 'Scheduled',
  postponed: 'Postponed',
  cancelled: 'Cancelled',
  forfeit_a: 'Forfeit, local loses',
  forfeit_b: 'Forfeit, visitor loses',
};

// GM only. One division: which teams play in it, the usual game times,
// and the schedule week by week.
export default function Division() {
  const { divisionId } = useParams();
  const navigate = useNavigate();
  const { isAdmin, loading: authLoading } = useAuth();
  const [division, setDivision] = useState(null);
  const [teams, setTeams] = useState([]);
  const [enrolled, setEnrolled] = useState([]);
  const [fixtures, setFixtures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('schedule');
  const [editingWeek, setEditingWeek] = useState(null); // draft week or null

  async function load() {
    try {
      const tree = await listLeagueTree();
      const d = divisionIndex(tree)[divisionId];
      if (!d) throw new Error('This division no longer exists.');
      const [allTeams, ids, fx] = await Promise.all([listTeams({ sport: d.sport }), listDivisionTeamIds(divisionId), listFixtures(divisionId)]);
      setDivision(d);
      setTeams(allTeams);
      setEnrolled(ids);
      setFixtures(fx);
    } catch (err) {
      setError(friendly(err));
    }
    setLoading(false);
  }

  useEffect(() => { if (isAdmin) load(); }, [isAdmin, divisionId]);

  const weeks = useMemo(() => {
    const byWeek = {};
    for (const f of fixtures) (byWeek[f.week] ||= []).push(f);
    return Object.keys(byWeek).map(Number).sort((a, b) => a - b).map((w) => ({ week: w, fixtures: byWeek[w], stage: byWeek[w][0].stage }));
  }, [fixtures]);

  if (!authLoading && !isAdmin) {
    return <AppScreen title="Division" back="/leagues"><p className="empty-state">Only the GM can set up leagues.</p></AppScreen>;
  }
  if (loading || !division) {
    return <AppScreen title="Division" back="/leagues">{error ? <p className="error-text">{error}</p> : <p className="empty-state">Loading...</p>}</AppScreen>;
  }

  const enrolledTeams = teams.filter((t) => enrolled.includes(t.id));

  async function toggleTeam(teamId, on) {
    setError('');
    try {
      await setDivisionTeam(divisionId, teamId, on);
      setEnrolled((prev) => (on ? [...prev, teamId] : prev.filter((x) => x !== teamId)));
    } catch (err) {
      setError(friendly(err));
    }
  }

  // New week: 7 days after the last scheduled week. Week 1 defaults to
  // the next division day from today; the season starts with it.
  function startNewWeek(copyFrom) {
    const last = weeks[weeks.length - 1];
    const week = last ? last.week + 1 : 1;
    const date = last
      ? addDays(toDateStr(new Date(last.fixtures[0].kickoffAt)), 7)
      : nextWeekday(toDateStr(new Date()), division.weekday);
    const stage = last?.stage || 'regular';
    const rows = copyFrom
      ? copyFrom.fixtures.map((f) => ({ time: timeOf(f.kickoffAt), field: f.field, teamAId: f.teamAId || '', teamBId: f.teamBId || '' }))
      : (division.timeSlots.length ? division.timeSlots : ['20:00']).map((t) => ({ time: t, field: division.field, teamAId: '', teamBId: '' }));
    setEditingWeek({ week, date, stage, rows });
  }

  async function saveWeek() {
    const { week, date, stage, rows } = editingWeek;
    const problems = [];
    rows.forEach((r, i) => {
      if (!r.teamAId || !r.teamBId) problems.push(`Game ${i + 1} needs both teams.`);
      else if (r.teamAId === r.teamBId) problems.push(`Game ${i + 1} has the same team on both sides.`);
      if (!r.time) problems.push(`Game ${i + 1} needs a time.`);
    });
    if (problems.length) {
      setError(problems.join(' '));
      return;
    }

    const warnings = [];
    const count = {};
    rows.forEach((r) => { count[r.teamAId] = (count[r.teamAId] || 0) + 1; count[r.teamBId] = (count[r.teamBId] || 0) + 1; });
    const twice = Object.keys(count).filter((id) => count[id] > 1).map((id) => teams.find((t) => t.id === id)?.name);
    if (twice.length) warnings.push(`${twice.join(', ')} ${twice.length === 1 ? 'plays' : 'play'} more than once this week.`);
    const sameSlot = rows.filter((r, i) => rows.findIndex((x) => x.time === r.time && x.field === r.field) !== i);
    if (sameSlot.length) warnings.push('Two games share the same time and place.');
    const lastWeek = weeks[weeks.length - 1];
    if (lastWeek && date <= toDateStr(new Date(lastWeek.fixtures[0].kickoffAt))) warnings.push(`${formatDay(date)} is on or before the last scheduled week.`);
    if (stage === 'final' && rows.length > 1) warnings.push('A final usually has one game.');
    if (weekdayOf(date) !== division.weekday) warnings.push(`${formatDay(date)} isn't a ${WEEKDAYS[division.weekday]}.`);
    if (warnings.length && !window.confirm(`${warnings.join('\n')}\n\nSave anyway?`)) return;

    setError('');
    try {
      await insertFixtures(rows.map((r) => ({
        divisionId, week, stage, kickoffAt: combine(date, r.time), field: r.field,
        teamAId: r.teamAId, teamBId: r.teamBId,
        teamAName: teams.find((t) => t.id === r.teamAId)?.name || 'Team 1',
        teamBName: teams.find((t) => t.id === r.teamBId)?.name || 'Team 2',
      })));
      setEditingWeek(null);
      setFixtures(await listFixtures(divisionId));
    } catch (err) {
      setError(friendly(err));
    }
  }

  async function changeFixture(f, changes) {
    setError('');
    try {
      await updateFixture(f.id, changes);
      setFixtures(await listFixtures(divisionId));
    } catch (err) {
      setError(friendly(err));
    }
  }

  async function removeFixture(f) {
    if (!window.confirm(`Remove ${f.teamAName} vs ${f.teamBName} from the schedule? A game already played for it keeps its stats.`)) return;
    try {
      await deleteFixture(f.id);
      setFixtures((prev) => prev.filter((x) => x.id !== f.id));
    } catch (err) {
      setError(friendly(err));
    }
  }

  return (
    <AppScreen title={division.label} back="/leagues">
      <p className="muted small" style={{ textAlign: 'center', marginTop: -8 }}>
        {division.league} · {division.season}
        {fixtures.length > 0 && ` · ${formatDay(toDateStr(new Date(fixtures[0].kickoffAt)))} to ${formatDay(toDateStr(new Date(fixtures[fixtures.length - 1].kickoffAt)))}`}
      </p>
      {division.completedAt && (
        <div className="champion-banner">
          <span>Finished</span>
          <strong>Champion: {division.championName || 'not set'}</strong>
        </div>
      )}
      {error && <p className="error-text">{error}</p>}

      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'schedule'} className={`tab${tab === 'schedule' ? ' is-active' : ''}`} onClick={() => setTab('schedule')}>Schedule</button>
        <button type="button" role="tab" aria-selected={tab === 'teams'} className={`tab${tab === 'teams' ? ' is-active' : ''}`} onClick={() => setTab('teams')}>Teams ({enrolled.length})</button>
      </div>

      {tab === 'teams' && (
        <>
          <p className="muted small">Only checked teams can be picked when scheduling this division.</p>
          {teams.map((t) => (
            <label key={t.id} className="roster-row" style={{ cursor: 'pointer' }}>
              <input type="checkbox" checked={enrolled.includes(t.id)} onChange={(e) => toggleTeam(t.id, e.target.checked)} style={{ width: 20, height: 20 }} />
              <span className="roster-name">{t.name}</span>
            </label>
          ))}
          <DivisionSettings division={division} onSaved={load} setError={setError} />
          <button
            type="button"
            className="text-button text-button-danger"
            style={{ alignSelf: 'flex-start' }}
            onClick={async () => {
              if (!window.confirm(`Delete ${division.label} and its schedule? Games already played keep their stats but lose their division label.`)) return;
              try { await deleteDivision(divisionId); navigate('/leagues'); } catch (err) { setError(friendly(err)); }
            }}
          >
            Delete division
          </button>
        </>
      )}

      {tab === 'schedule' && (
        <>
          {enrolledTeams.length < 2 && !editingWeek && (
            <p className="empty-state">Check at least two teams under Teams before scheduling.</p>
          )}

          {weeks.map(({ week, stage, fixtures: wf }) => (
            <section key={week} className="card-raised" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="roster-head" style={{ marginTop: 0 }}>
                <strong style={{ color: 'var(--ink)' }}>
                  Week {week}{' '}
                  {stage !== 'regular' && <span className={`chip ${stage === 'final' ? 'chip-red' : 'chip-amber'}`} style={{ marginLeft: 6 }}>{STAGES[stage]}</span>}
                </strong>
                <span className="muted small">{formatDay(toDateStr(new Date(wf[0].kickoffAt)))}</span>
              </div>
              {wf.map((f) => (
                <div key={f.id} className="roster-edit" style={{ padding: 10, gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <strong style={{ color: 'var(--ink)', fontSize: 15 }}>{f.teamAName} vs {f.teamBName}</strong>
                    <span className="muted small" style={{ whiteSpace: 'nowrap' }}>{formatTime(f.kickoffAt)}{f.field ? ` · ${f.field}` : ''}</span>
                  </div>
                  <div className="inline-row">
                    <select className="field field-sm" aria-label="Status" value={f.status} onChange={(e) => changeFixture(f, { status: e.target.value })} style={{ fontSize: 15 }}>
                      {Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                    <button type="button" className="btn btn-danger btn-sm" style={{ minWidth: 88 }} onClick={() => removeFixture(f)}>Remove</button>
                  </div>
                </div>
              ))}
            </section>
          ))}

          {editingWeek ? (
            <WeekEditor
              draft={editingWeek}
              setDraft={setEditingWeek}
              teams={enrolledTeams}
              court={fieldWord(division.sport)}
              defaultField={division.field}
              onSave={saveWeek}
              onCancel={() => { setEditingWeek(null); setError(''); }}
            />
          ) : enrolledTeams.length >= 2 && !division.completedAt && (
            <div className="btn-row">
              <button type="button" className="btn btn-primary" onClick={() => startNewWeek(null)}>Add week</button>
              {weeks.length > 0 && (
                <button type="button" className="btn btn-secondary" onClick={() => startNewWeek(weeks[weeks.length - 1])}>Copy last week</button>
              )}
            </div>
          )}

          {!editingWeek && weeks.length > 0 && (
            <CompleteDivision division={division} teams={enrolledTeams} finalFixture={fixtures.filter((f) => f.stage === 'final').slice(-1)[0]} onDone={load} setError={setError} />
          )}
        </>
      )}
    </AppScreen>
  );
}

function WeekEditor({ draft, setDraft, teams, court, defaultField, onSave, onCancel }) {
  const setRow = (i, changes) => setDraft({ ...draft, rows: draft.rows.map((r, j) => (j === i ? { ...r, ...changes } : r)) });
  const usedIds = (i) => draft.rows.flatMap((r, j) => (j === i ? [] : [r.teamAId, r.teamBId])).filter(Boolean);

  return (
    <section className="team-card">
      <div className="team-card-head">
        <span className="team-row-name">Week {draft.week}</span>
      </div>
      <div className="team-card-body">
        <label className="field-label">Date</label>
        <input type="date" className="field field-sm" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
        <label className="field-label">Stage</label>
        <div className="tabs tabs-3" role="radiogroup" aria-label="Stage">
          {Object.entries(STAGES).map(([k, v]) => (
            <button key={k} type="button" role="radio" aria-checked={draft.stage === k} className={`tab${draft.stage === k ? ' is-active' : ''}`} onClick={() => setDraft({ ...draft, stage: k })}>
              {v === 'Regular season' ? 'Regular' : v}
            </button>
          ))}
        </div>
        {draft.rows.map((r, i) => (
          <div key={i} className="roster-edit">
            <div className="inline-row">
              <input type="time" step={900} className="field field-sm" aria-label="Time" value={r.time} onChange={(e) => setRow(i, { time: e.target.value })} />
              <input className="field field-sm" aria-label={court} placeholder={court} value={r.field || ''} onChange={(e) => setRow(i, { field: e.target.value })} />
            </div>
            <TeamSelect label="Local" value={r.teamAId} teams={teams} used={usedIds(i)} other={r.teamBId} onChange={(v) => setRow(i, { teamAId: v })} />
            <TeamSelect label="Visitor" value={r.teamBId} teams={teams} used={usedIds(i)} other={r.teamAId} onChange={(v) => setRow(i, { teamBId: v })} />
            {draft.rows.length > 1 && (
              <button type="button" className="text-button text-button-danger" style={{ alignSelf: 'flex-start', fontSize: 14 }} onClick={() => setDraft({ ...draft, rows: draft.rows.filter((_, j) => j !== i) })}>
                Remove game
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => setDraft({ ...draft, rows: [...draft.rows, { time: draft.rows[draft.rows.length - 1]?.time || '20:00', field: defaultField, teamAId: '', teamBId: '' }] })}
        >
          Add another game
        </button>
        <div className="btn-row">
          <button type="button" className="btn btn-primary btn-sm" onClick={onSave}>Save week</button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>Cancel</button>
        </div>
      </div>
    </section>
  );
}

// Teams already playing in another game this week are marked, and the
// opponent can't be picked again.
function TeamSelect({ label, value, teams, used, other, onChange }) {
  return (
    <select className="field field-sm" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} style={{ fontSize: 15 }}>
      <option value="">{label}: pick a team</option>
      {teams.map((t) => (
        <option key={t.id} value={t.id} disabled={t.id === other}>
          {label}: {t.name}{used.includes(t.id) ? ' (twice this week)' : ''}
        </option>
      ))}
    </select>
  );
}

function DivisionSettings({ division, onSaved, setError }) {
  const [slots, setSlots] = useState(division.timeSlots.join(', '));
  const [field, setField] = useState(division.field);
  const parsed = parseTimeSlots(slots);
  const court = fieldWord(division.sport);
  return (
    <div className="roster-edit">
      <strong style={{ color: 'var(--ink)' }}>Usual game times and {court.toLowerCase()}</strong>
      <p className="muted small">New weeks start with these. You can still change any single game.</p>
      <input className="field field-sm" aria-label="Game times" value={slots} onChange={(e) => setSlots(e.target.value)} />
      <input className="field field-sm" aria-label={court} placeholder={court} value={field} onChange={(e) => setField(e.target.value)} />
      <button
        type="button"
        className="btn btn-secondary btn-sm"
        disabled={parsed.length === 0}
        onClick={async () => {
          try { await updateDivision(division.id, { timeSlots: parsed, field }); await onSaved(); } catch (err) { setError(friendly(err)); }
        }}
      >
        Save times and {court.toLowerCase()}
      </button>
    </div>
  );
}

// Finish the division and name the champion. Defaults to a team from the
// final, if one is scheduled. Reopening undoes it.
function CompleteDivision({ division, teams, finalFixture, onDone, setError }) {
  const [open, setOpen] = useState(false);
  const [champion, setChampion] = useState('');

  if (division.completedAt) {
    return (
      <button
        type="button"
        className="text-button"
        style={{ alignSelf: 'center' }}
        onClick={async () => {
          if (!window.confirm('Reopen this division? The champion is cleared and new weeks can be added again.')) return;
          try { await reopenDivision(division.id); await onDone(); } catch (err) { setError(friendly(err)); }
        }}
      >
        Reopen division
      </button>
    );
  }

  if (!open) {
    return (
      <button type="button" className="btn btn-secondary" onClick={() => { setChampion(finalFixture?.teamAId || ''); setOpen(true); }}>
        Complete division
      </button>
    );
  }

  const finalists = finalFixture ? [finalFixture.teamAId, finalFixture.teamBId].filter(Boolean) : [];
  const list = finalists.length ? teams.filter((t) => finalists.includes(t.id)).concat(teams.filter((t) => !finalists.includes(t.id))) : teams;

  return (
    <div className="roster-edit">
      <strong style={{ color: 'var(--ink)' }}>Who won {division.label}?</strong>
      <p className="muted small">
        {finalFixture ? `The final was ${finalFixture.teamAName} vs ${finalFixture.teamBName}.` : 'No final is scheduled. You can still pick the champion.'}
        {' '}After this, no new weeks can be added. Stats stay.
      </p>
      <select className="field field-sm" aria-label="Champion" value={champion} onChange={(e) => setChampion(e.target.value)}>
        <option value="">Pick the champion</option>
        {list.map((t) => <option key={t.id} value={t.id}>{t.name}{finalists.includes(t.id) ? ' (finalist)' : ''}</option>)}
      </select>
      <div className="btn-row">
        <button
          type="button"
          className="btn btn-primary btn-sm"
          disabled={!champion}
          onClick={async () => {
            try {
              await completeDivision(division.id, champion, teams.find((t) => t.id === champion)?.name || null);
              setOpen(false);
              await onDone();
            } catch (err) {
              setError(friendly(err));
            }
          }}
        >
          Complete division
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </div>
  );
}
