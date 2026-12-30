import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import FormatPicker from '../components/FormatPicker.jsx';
import GameHeader, { BackButton } from '../components/GameHeader.jsx';
import GamePlays from '../components/GamePlays.jsx';
import GameStats from '../components/GameStats.jsx';
import HeroBack from '../components/HeroBack.jsx';
import ScoreBox from '../components/ScoreBox.jsx';
import VolleyTracker from '../components/VolleyTracker.jsx';
import { gameRows, VOLLEYBALL } from '../lib/scoring.js';
import { DEFAULT_FORMAT, DEFAULT_TEAM_SIZE, matchScore, setsLine } from '../lib/volleyball.js';

// Guest volleyball. Same promise as the football one: everything lives in
// this component, so leaving the screen deletes it.
export default function GuestVolleyball() {
  const navigate = useNavigate();
  const [phase, setPhase] = useState('setup'); // 'setup' | 'live' | 'summary'
  const [format, setFormat] = useState(DEFAULT_FORMAT);
  const [teamSize, setTeamSize] = useState(DEFAULT_TEAM_SIZE);
  const [plays, setPlays] = useState([]);
  const [confirm, setConfirm] = useState(null); // 'end' | 'exit'
  const counter = useRef(0);

  function addPlay(partial) {
    counter.current += 1;
    const n = counter.current;
    setPlays((prev) => [...prev, { id: `guest_${n}`, gameId: 'guest', sequence: n, isUndone: false, ...partial }]);
  }

  const undoPlay = (id) => setPlays((prev) => prev.map((p) => (p.id === id ? { ...p, isUndone: true } : p)));

  if (phase === 'setup') {
    return (
      <div className="hero-screen">
        <HeroBack to="/" label="Back" />
        <h1 className="hero-title hero-title-sm">Beach Volleyball</h1>
        <p className="hero-tagline" style={{ marginTop: 12 }}>Guest game</p>
        <div className="hero-body">
          <FormatPicker format={format} teamSize={teamSize} onFormat={setFormat} onTeamSize={setTeamSize} />
          <button type="button" className="pill pill-primary" style={{ marginTop: 24 }} onClick={() => setPhase('live')}>Start Game</button>
        </div>
      </div>
    );
  }

  if (phase === 'summary') {
    const score = matchScore(plays, format);
    const sets = setsLine(score.setScores, format);
    return (
      <div className="screen-light">
        <GameHeader />
        <div className="guest-banner">Guest game. Nothing here is saved.</div>
        <main className="page">
          <h1 className="page-title">Final Score</h1>
          <ScoreBox nameA="Team 1" nameB="Team 2" scoreA={score.A} scoreB={score.B}>
            {sets && <strong className="set-line">{sets}</strong>}
            <span>Sign up if you want your games and stats to stick around.</span>
          </ScoreBox>
          <h2 className="section-title">Stat Sheet</h2>
          <GameStats sport={VOLLEYBALL} nameA="Team 1" nameB="Team 2" rowsA={gameRows(VOLLEYBALL, plays, 'A')} rowsB={gameRows(VOLLEYBALL, plays, 'B')} />
          <h2 className="section-title">Play by Play</h2>
          <GamePlays sport={VOLLEYBALL} format={format} plays={plays} />
          <button type="button" className="btn btn-primary" onClick={() => navigate('/')}>Done</button>
        </main>
      </div>
    );
  }

  return (
    <div className="screen-light">
      <GameHeader left={<BackButton label="Exit game" onClick={() => setConfirm('exit')} />} />
      <div className="guest-banner">Guest game. Nothing here is saved.</div>
      <main className="tracker-page">
        <VolleyTracker
          plays={plays}
          format={format}
          teamSize={teamSize}
          teamA={{ name: 'Team 1', roster: [] }}
          teamB={{ name: 'Team 2', roster: [] }}
          addPlay={addPlay}
          undoPlay={undoPlay}
          onChangeFormat={(f, n) => { setFormat(f); setTeamSize(n); }}
          onEnd={() => setConfirm('end')}
        />
      </main>

      {confirm && (
        <ConfirmDialog
          title={confirm === 'end' ? 'End the Game?' : 'Exit the Game?'}
          message={confirm === 'end'
            ? 'You\'ll see the stat sheet next, then it\'s gone for good. This is a guest game.'
            : 'Nothing from a guest game is saved, so leaving now loses it for good.'}
          cancelLabel={confirm === 'end' ? 'Keep Playing' : 'Stay'}
          confirmLabel={confirm === 'end' ? 'End Game' : 'Exit'}
          onConfirm={() => {
            if (confirm === 'exit') { navigate('/'); return; }
            setConfirm(null);
            setPhase('summary');
          }}
          onCancel={() => setConfirm(null)}
        />
      )}
    </div>
  );
}
