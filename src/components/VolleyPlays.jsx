// Rally by rally list, newest first, with the score after each one. Only
// the last rally can be undone: removing an older one could change who
// won a set.
const TITLES = { KILL: 'Kill', ACE: 'Ace', BLOCK: 'Block', OPP_ERROR: 'Opponent Error' };

export default function VolleyPlays({ plays, match, onUndo, namesA = {}, namesB = {}, teamAName = 'Team 1', teamBName = 'Team 2' }) {
  const rallies = plays.filter((p) => match.after[p.id]).sort((a, b) => b.sequence - a.sequence);
  if (rallies.length === 0) return <p className="play-empty">No points yet. Each rally shows up here as you score it.</p>;

  return (
    <ol className="play-list">
      {rallies.map((p) => {
        const score = match.after[p.id];
        // An error belongs to a player on the other team.
        const playerSide = p.type === 'OPP_ERROR' ? (p.side === 'A' ? 'B' : 'A') : p.side;
        const name = (playerSide === 'A' ? namesA : namesB)[p.primaryNumber];
        const team = playerSide === 'A' ? teamAName : teamBName;
        const who = p.primaryNumber ? `#${p.primaryNumber}${name ? ` ${name}` : ''}` : null;
        const line = p.type === 'OPP_ERROR' ? `by ${who ? `${who}, ` : ''}${team}` : who ? `by ${who}` : 'Player not recorded';
        return (
          <li key={p.id} className={`play-card side-${p.side.toLowerCase()}`}>
            <div className="play-card-text">
              <span className="play-card-team">{p.side === 'A' ? teamAName : teamBName}</span>
              <span className="play-card-title">{TITLES[p.type]}</span>
              <span className="play-card-line">{line}</span>
            </div>
            <div className="play-card-value">
              <span className="play-card-big">{score.A}-{score.B}</span>
              {match.setCount > 1 && <span className="play-card-unit">SET {score.set}</span>}
              {onUndo && p.id === match.lastRallyId && (
                <button type="button" className="play-card-undo" onClick={onUndo}>Undo</button>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
