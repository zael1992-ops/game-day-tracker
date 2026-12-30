import { NavLink } from 'react-router-dom';
import { HomeIcon, TeamsIcon, StatsIcon, NewGameIcon, PlayersIcon, VolleyballIcon } from './Icons.jsx';
import { useSport } from '../lib/SportContext.jsx';
import { VOLLEYBALL } from '../lib/scoring.js';

const TABS = [
  { to: '/home', label: 'Home', Icon: HomeIcon },
  { to: '/teams', label: 'Teams', Icon: TeamsIcon },
  { to: '/stats', label: 'Statistics', Icon: StatsIcon },
  { to: '/game/new', label: 'New Game', Icon: NewGameIcon },
];

// The football tabs use a helmet and a football.
const VOLLEYBALL_ICONS = { '/teams': PlayersIcon, '/game/new': VolleyballIcon };

// Bottom tab bar on the light screens (Teams, Statistics, game lists,
// Game summary). Not shown during a game, so tracking stays focused.
// `active` forces a tab on for screens that aren't one of the four
// routes (Games in progress, Pending review and Game summary use Home).
export default function BottomNav({ active }) {
  const { sportId } = useSport();
  return (
    <nav className="bottom-nav" aria-label="Main">
      {TABS.map(({ to, label, Icon }) => {
        const TabIcon = (sportId === VOLLEYBALL && VOLLEYBALL_ICONS[to]) || Icon;
        return (
          <NavLink
            key={to}
            to={to}
            end
            className={({ isActive }) => `bottom-nav-tab${isActive || active === to ? ' is-active' : ''}`}
          >
            <TabIcon />
            <span>{label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
