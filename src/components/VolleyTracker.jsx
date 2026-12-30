import { useRef, useState } from 'react';
import Dialog from './Dialog.jsx';
import FormatPicker from './FormatPicker.jsx';
import PlayerPicker from './PlayerPicker.jsx';
import TeamLogo from './TeamLogo.jsx';
import VolleyPanel from './VolleyPanel.jsx';
import VolleyPlays from './VolleyPlays.jsx';
import { DEFAULT_TEAM_SIZE, getFormat, idsToUndo, replay } from '../lib/volleyball.js';

const QUESTIONS = { KILL: 'Who Got the Kill?', ACE: 'Who Served the Ace?', BLOCK: 'Who Blocked It?', OPP_ERROR: 'Whose Error?' };

// The volleyball live hub, shared by saved games and guest games. The
// parent stores the plays; everything shown here is worked out from them.
//   teamA / teamB: { name, logo, roster: [{ number, name }], onRename }
//   onChangeFormat: optional, offered until the first point
export default function VolleyTracker({ plays, format, teamSize = DEFAULT_TEAM_SIZE, teamA, teamB, addPlay, undoPlay, onChangeFormat, onEnd }) {
  const match = replay(plays, format);
  const [asking, setAsking] = useState(null); // { side, type }
  const [changingServer, setChangingServer] = useState(false);
  const [editingFormat, setEditingFormat] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);

  const team = { A: teamA, B: teamB };
  const other = { A: 'B', B: 'A' };
  const names = (t) => Object.fromEntries(t.roster.filter((p) => p.name).map((p) => [p.number, p.name]));

  // One save at a time, so a double tap can't log a rally twice.
  async function save(action) {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      await action();
    } catch {
      setError('That didn\'t save. Check your connection and try again.');
    }
    busy.current = false;
    setSaving(false);
  }

  function pickPlayer(number) {
    const { side, type } = asking;
    setAsking(null);
    save(() => addPlay({ side, type, primaryNumber: number, points: 1 }));
  }

  function chooseServer(side) {
    setChangingServer(false);
    save(() => addPlay({ side, type: 'SERVE_FIRST', primaryNumber: null, points: 0 }));
  }

  function undo() {
    save(async () => {
      for (const id of idsToUndo(plays, match.lastRallyId)) await undoPlay(id);
    });
  }

  const askServer = match.betweenSets && (!match.serverChosen || changingServer);
  const finishedSets = match.sets.filter((s) => s.winner);
  const panel = (side) => ({
    side,
    name: team[side].name,
    logo: team[side].logo,
    onRename: team[side].onRename,
    disabled: Boolean(match.winner) || saving,
    canAce: match.server === null || match.server === side,
    onRally: (type) => setAsking({ side, type }),
  });

  return (
    <>
      <VolleyPanel label="Local" {...panel('A')} />

      <div className="volley-band">
        <div className="volley-band-row">
          <Side team={teamA} side="A" serving={!match.winner && match.server === 'A'} />
          <div className="volley-score" aria-label={`${teamA.name} ${match.current.A}, ${teamB.name} ${match.current.B}`}>
            {match.setCount > 1 && <span className="volley-set">Set {match.setNumber} · Sets {match.won.A}-{match.won.B}</span>}
            <span className="score-band-score">{match.current.A} - {match.current.B}</span>
            {match.setCount > 1 && finishedSets.length > 0 && !match.winner && (
              <span className="volley-set">{finishedSets.map((s) => `${s.A}-${s.B}`).join(', ')}</span>
            )}
          </div>
          <Side team={teamB} side="B" serving={!match.winner && match.server === 'B'} />
        </div>

        {/* Always the same height, so the buttons below never jump. */}
        <div className={`volley-note${match.switchSides ? ' is-alert' : ''}${match.winner ? ' is-done' : ''}`} aria-live="polite">
          {match.winner && <strong>{team[match.winner].name} win{match.setCount > 1 ? ` ${match.won[match.winner]}-${match.won[other[match.winner]]}` : ''}. Tap End Game.</strong>}
          {match.switchSides && <strong>Switch sides</strong>}
          {askServer && (
            <>
              <span>Who serves first?</span>
              <div className="volley-serve">
                {['A', 'B'].map((s) => (
                  <button key={s} type="button" className="btn btn-secondary btn-sm" disabled={saving} onClick={() => chooseServer(s)}>{team[s].name}</button>
                ))}
              </div>
            </>
          )}
          {!match.winner && !match.switchSides && !askServer && match.server && (
            <span>
              {team[match.server].name} {match.betweenSets ? 'serves first' : 'to serve'}
              {match.betweenSets && <button type="button" className="text-button volley-change" onClick={() => setChangingServer(true)}>Change</button>}
            </span>
          )}
        </div>
      </div>

      <VolleyPanel label="Visitor" {...panel('B')} />

      {error && <p className="error-text" role="alert">{error}</p>}

      {!match.lastRallyId && onChangeFormat && (
        <p className="muted small" style={{ textAlign: 'center' }}>
          {getFormat(format).name}, {teamSize} vs {teamSize}
          <button type="button" className="text-button volley-change" onClick={() => setEditingFormat(true)}>Change</button>
        </p>
      )}

      <button type="button" className="btn btn-danger-solid" style={{ marginTop: 8 }} disabled={saving} onClick={() => onEnd(match)}>End Game</button>

      <h2 className="section-title">Play by Play</h2>
      <VolleyPlays plays={plays} match={match} onUndo={undo} namesA={names(teamA)} namesB={names(teamB)} teamAName={teamA.name} teamBName={teamB.name} />

      {asking && (() => {
        const t = team[asking.type === 'OPP_ERROR' ? other[asking.side] : asking.side];
        return (
          <PlayerPicker title={QUESTIONS[asking.type]} teamName={t.name} roster={t.roster} teamSize={teamSize} onPick={pickPlayer} onCancel={() => setAsking(null)} />
        );
      })()}

      {editingFormat && (
        <FormatDialog
          format={getFormat(format).id}
          teamSize={teamSize}
          onSave={(f, n) => { setEditingFormat(false); save(() => onChangeFormat(f, n)); }}
          onCancel={() => setEditingFormat(false)}
        />
      )}
    </>
  );
}

function Side({ team, side, serving }) {
  return (
    <div className="volley-side">
      <TeamLogo name={team.name} logo={team.logo} side={side} size={40} />
      <span className={`volley-serving${serving ? ' is-on' : ''}`}>{serving ? 'Serving' : ''}</span>
    </div>
  );
}

function FormatDialog({ format, teamSize, onSave, onCancel }) {
  const [f, setF] = useState(format);
  const [n, setN] = useState(teamSize);
  return (
    <Dialog title="Match Format">
      <FormatPicker format={f} teamSize={n} onFormat={setF} onTeamSize={setN} selectClass="field" labelClass="field-label" />
      <div className="dialog-actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancel</button>
        <button type="button" className="btn btn-primary" onClick={() => onSave(f, n)}>Save</button>
      </div>
    </Dialog>
  );
}
