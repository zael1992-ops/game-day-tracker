import { FORMATS, TEAM_SIZES } from '../lib/volleyball.js';

// Match format and players per team. Used on New Game, guest games, and
// in the live hub before the first point.
export default function FormatPicker({ format, teamSize, onFormat, onTeamSize, selectClass = 'pill-select', labelClass = 'hero-label' }) {
  return (
    <>
      <label htmlFor="format" className={labelClass}>Format</label>
      <select id="format" className={selectClass} value={format} onChange={(e) => onFormat(e.target.value)}>
        {FORMATS.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
      </select>
      <label htmlFor="team-size" className={labelClass}>Players</label>
      <select id="team-size" className={selectClass} value={teamSize} onChange={(e) => onTeamSize(Number(e.target.value))}>
        {TEAM_SIZES.map((n) => <option key={n} value={n}>{n} vs {n}</option>)}
      </select>
    </>
  );
}
