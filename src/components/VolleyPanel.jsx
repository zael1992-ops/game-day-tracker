import TeamLogo from './TeamLogo.jsx';
import { PencilIcon } from './Icons.jsx';

// One team's buttons in the volleyball live hub. Each one is a rally that
// this team won. Only the serving team can score an ace.
export default function VolleyPanel({ side, name, logo, label, onRename, disabled, canAce, onRally }) {
  const btn = (type, text, extra = '', off = false) => (
    <button type="button" className={`tracker-btn ${extra}`} disabled={disabled || off} onClick={() => onRally(type)}>{text}</button>
  );
  return (
    <section className={`tracker-panel side-${side.toLowerCase()}`} aria-label={`${name} scoring`}>
      <div className="tracker-team">
        <TeamLogo name={name} logo={logo} side={side} size={40} />
        <span className="tracker-team-name">{name}</span>
        <span className="tracker-team-label">{label}</span>
        {onRename && (
          <button type="button" className="icon-button icon-button-dark" onClick={onRename} aria-label={`Rename ${name}`}>
            <PencilIcon size={20} />
          </button>
        )}
      </div>
      {btn('KILL', 'Kill', 'tracker-btn-wide')}
      <div className="tracker-row tracker-row-3">
        {btn('ACE', 'Ace', '', !canAce)}
        {btn('BLOCK', 'Block')}
        {btn('OPP_ERROR', 'Opponent Error', 'tracker-btn-small')}
      </div>
    </section>
  );
}
