import { useLocation, useNavigate } from 'react-router-dom';
import HeroBack from '../components/HeroBack.jsx';
import { useAuth } from '../lib/AuthContext.jsx';
import { useSport } from '../lib/SportContext.jsx';
import { SPORTS } from '../lib/sports.js';

// Shown once per phone, and again from the sport pill on Home.
export default function ChooseSport() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { sportId, chooseSport } = useSport();

  const goTo = location.state?.from || (user ? '/home' : '/');
  // Logged in with nothing picked yet: there's nowhere to go back to.
  const backTo = !user ? '/' : sportId ? '/home' : null;

  function pick(id) {
    chooseSport(id);
    navigate(goTo, { replace: true });
  }

  return (
    <div className="hero-screen">
      {backTo && <HeroBack to={backTo} />}
      <h1 className="hero-title hero-title-sm">Choose Your Sport</h1>

      <div className="hero-body sport-list">
        {SPORTS.map((s) => (
          <button
            key={s.id}
            type="button"
            className={`sport-card sport-card-${s.id}${s.id === sportId ? ' is-current' : ''}`}
            disabled={!s.available}
            aria-current={s.id === sportId ? 'true' : undefined}
            onClick={() => pick(s.id)}
          >
            <span className="sport-card-name">{s.name}</span>
            {!s.available && <span className="sport-card-note">Coming soon</span>}
            {s.id === sportId && <span className="sport-card-note">Selected</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
