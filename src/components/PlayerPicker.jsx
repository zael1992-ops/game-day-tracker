import { useState } from 'react';
import Dialog from './Dialog.jsx';
import NumberPad from './NumberPad.jsx';

// Who made the play, as one button per player. Uses the team's roster, or
// players 1, 2... when there isn't one.
// onPick(null) means the tracker didn't see who it was.
export default function PlayerPicker({ title, teamName, roster, teamSize, onPick, onCancel }) {
  const [typing, setTyping] = useState(false);
  const names = Object.fromEntries(roster.filter((p) => p.name).map((p) => [p.number, p.name]));

  if (typing) {
    return <NumberPad title={title} names={names} teamName={teamName} onSubmit={onPick} onCancel={() => setTyping(false)} />;
  }

  const players = roster.length > 0
    ? [...roster].sort((a, b) => Number(a.number) - Number(b.number))
    : Array.from({ length: teamSize }, (_, i) => ({ number: String(i + 1), name: null }));

  return (
    <Dialog title={title} body={teamName}>
      <div className="player-grid">
        {players.map((p) => (
          <button key={p.number} type="button" className="player-btn" onClick={() => onPick(p.number)}>
            <span className="player-btn-num">#{p.number}</span>
            {p.name && <span className="player-btn-name">{p.name}</span>}
          </button>
        ))}
      </div>
      <button type="button" className="btn btn-secondary" onClick={() => onPick(null)}>Not sure</button>
      <button type="button" className="dialog-link" onClick={() => setTyping(true)}>Other number</button>
      <button type="button" className="dialog-link" onClick={onCancel}>Cancel</button>
    </Dialog>
  );
}
