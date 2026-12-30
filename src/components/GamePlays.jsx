import PlayByPlay from './PlayByPlay.jsx';
import VolleyPlays from './VolleyPlays.jsx';
import { VOLLEYBALL } from '../lib/scoring.js';
import { replay } from '../lib/volleyball.js';

// Read-only play by play for a game of any sport.
export default function GamePlays({ sport, format, plays, ...names }) {
  if (sport === VOLLEYBALL) return <VolleyPlays plays={plays} match={replay(plays, format)} {...names} />;
  return <PlayByPlay plays={plays} readOnly {...names} />;
}
