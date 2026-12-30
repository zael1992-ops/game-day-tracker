import { useEffect, useState } from 'react';
import AppScreen from '../components/AppScreen.jsx';
import { listConfirmedGames, listTeams, listRosterSlots, listPlaysForGames, deleteGame, listLeagueTree, divisionIndex, divisionLabel } from '../lib/dataStore.js';
import { useSport } from '../lib/SportContext.jsx';
import { useAuth } from '../lib/AuthContext.jsx';
import SwipeToDelete from '../components/SwipeToDelete.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { emptyRow, finalDetail, teamTotals } from '../lib/scoring.js';
import GameCard from '../components/GameCard.jsx';
import StatTable from '../components/StatTable.jsx';
import { formatKickoff } from '../lib/kickoff.js';

export default function Stats() {
  const { sportId } = useSport();
  const [tab, setTab] = useState('games'); // 'games' | 'team'
  const [games, setGames] = useState([]);
  const [teams, setTeams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tree, setTree] = useState([]);
  // 'all' | 'friendly' | 'season:<id>' | 'division:<id>'
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    Promise.all([listConfirmedGames({ sport: sportId }), listTeams({ includeDeleted: true, sport: sportId }), listLeagueTree({ sport: sportId }).catch(() => [])]).then(([g, t, tr]) => {
      setGames(g);
      setTeams(t);
      setTree(tr);
      setLoading(false);
    });
  }, [sportId]);

  const divisions = divisionIndex(tree);
  const matches = (g) => {
    if (filter === 'all') return true;
    if (filter === 'friendly') return !g.divisionId;
    const [kind, id] = filter.split(':');
    if (kind === 'division') return g.divisionId === id;
    if (kind === 'season') return divisions[g.divisionId]?.seasonId === id;
    return true;
  };

  return (
    <AppScreen title="Statistics">
      <div className="tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'games'} className={`tab${tab === 'games' ? ' is-active' : ''}`} onClick={() => setTab('games')}>Game Stats</button>
        <button type="button" role="tab" aria-selected={tab === 'team'} className={`tab${tab === 'team' ? ' is-active' : ''}`} onClick={() => setTab('team')}>Team Stats</button>
      </div>

      {tree.length > 0 && (
        <select className="field" aria-label="League filter" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">All games</option>
          <option value="friendly">Friendlies only</option>
          {tree.map((l) => l.seasons.map((se) => (
            <optgroup key={se.id} label={`${l.name} · ${se.name} ${se.year}`}>
              <option value={`season:${se.id}`}>All of {l.name} {se.name} {se.year}</option>
              {se.divisions.map((d) => <option key={d.id} value={`division:${d.id}`}>{divisionLabel(d)}</option>)}
            </optgroup>
          )))}
        </select>
      )}

      {loading && <p className="empty-state">Loading...</p>}

      {!loading && tab === 'games' && (
        <GamesRegistry
          games={games.filter(matches)}
          teams={teams}
          divisions={divisions}
          filtered={filter !== 'all'}
          onDeleted={(id) => setGames((prev) => prev.filter((g) => g.id !== id))}
        />
      )}
      {!loading && tab === 'team' && <TeamStats sport={sportId} teams={teams} matches={matches} filterKey={filter} />}
    </AppScreen>
  );
}

function GamesRegistry({ games, teams, divisions = {}, filtered = false, onDeleted }) {
  const { user, isAdmin } = useAuth();
  const [toDelete, setToDelete] = useState(null);

  if (games.length === 0) return <p className="empty-state">{filtered ? 'No confirmed games for this filter.' : 'No confirmed games yet.'}</p>;

  const canDelete = (g) => isAdmin || (user && g.ownerId === user.id);
  const nameFor = (g, side) => {
    const id = side === 'A' ? g.teamAId : g.teamBId;
    return teams.find((t) => t.id === id)?.name || (side === 'A' ? g.teamAName : g.teamBName) || (side === 'A' ? 'Team 1' : 'Team 2');
  };

  async function confirmDelete() {
    const g = toDelete;
    setToDelete(null);
    try {
      await deleteGame(g.id);
      onDeleted(g.id);
    } catch (err) {
      alert(`Couldn't delete the game. ${err.message}`);
    }
  }

  return (
    <>
      <p className="muted small">
        Every confirmed game. Tap one to see its stat sheet.
        {games.some(canDelete) && ' Swipe left or press and hold a game to delete it.'}
      </p>
      {games.map((g) => {
        const teamA = teams.find((t) => t.id === g.teamAId);
        const teamB = teams.find((t) => t.id === g.teamBId);
        const card = (
          <GameCard
            to={`/game/${g.id}/summary`}
            nameA={nameFor(g, 'A')}
            nameB={nameFor(g, 'B')}
            logoA={teamA?.logo}
            logoB={teamB?.logo}
            scoreA={g.scoreA}
            scoreB={g.scoreB}
            caption={formatKickoff(g.kickoffAt)}
          >
            {finalDetail(g) && <strong className="set-line">{finalDetail(g)}</strong>}
            {divisions[g.divisionId]
              ? <span className="league-tag">{divisions[g.divisionId].league} · {divisions[g.divisionId].label}</span>
              : <span className="league-tag friendly">Friendly</span>}
          </GameCard>
        );
        return canDelete(g) ? (
          <SwipeToDelete key={g.id} onDelete={() => setToDelete(g)}>{card}</SwipeToDelete>
        ) : (
          <div key={g.id}>{card}</div>
        );
      })}

      {toDelete && (
        <ConfirmDialog
          title="Delete This Game?"
          message={`${nameFor(toDelete, 'A')} ${toDelete.scoreA} - ${toDelete.scoreB} ${nameFor(toDelete, 'B')}, ${formatKickoff(toDelete.kickoffAt)}. ${isAdmin ? 'It moves to Recently Deleted, where you can restore it for 30 days.' : 'Its stats are removed from every total. Only the GM can restore it.'}`}
          confirmLabel="Delete"
          onConfirm={confirmDelete}
          onCancel={() => setToDelete(null)}
        />
      )}
    </>
  );
}

function TeamStats({ sport, teams, matches = () => true, filterKey = 'all' }) {
  const [selectedTeamId, setSelectedTeamId] = useState('');
  const [rows, setRows] = useState(null);
  const [loadingTeam, setLoadingTeam] = useState(false);

  async function selectTeam(teamId) {
    setSelectedTeamId(teamId);
    if (!teamId) {
      setRows(null);
      return;
    }
    setLoadingTeam(true);
    const allConfirmed = await listConfirmedGames();
    const teamGames = allConfirmed.filter((g) => (g.teamAId === teamId || g.teamBId === teamId) && matches(g));
    const [plays, slots] = await Promise.all([
      listPlaysForGames(teamGames.map((g) => g.id)),
      listRosterSlots(teamId),
    ]);
    const totals = teamTotals(sport, teamGames, plays, teamId);
    const merged = slots.map((s) => ({
      number: s.number,
      name: s.personName,
      ...(totals[s.number] || emptyRow(sport)),
    }));
    setRows(merged);
    setLoadingTeam(false);
  }

  // Re-run the totals when the league filter changes.
  useEffect(() => {
    if (selectedTeamId) selectTeam(selectedTeamId);
  }, [filterKey]);

  return (
    <>
      <select className="field" aria-label="Team" value={selectedTeamId} onChange={(e) => selectTeam(e.target.value)}>
        <option value="">Choose a team...</option>
        {teams.filter((t) => !t.deletedAt).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </select>

      {loadingTeam && <p className="empty-state">Loading...</p>}

      {!loadingTeam && rows && (
        <StatTable key={selectedTeamId} sport={sport} rows={rows} emptyText="This team has no roster yet. Add players under Manage Teams." />
      )}
    </>
  );
}
