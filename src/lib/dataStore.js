// Supabase-backed CRUD for every logged-in action. Row Level Security
// (set up in supabase/schema.sql) means every call here is already
// scoped to whoever's logged in - there's no owner_id to manage by
// hand, Postgres enforces it.
//
// Table columns are snake_case, the rest of the app speaks camelCase -
// the mapping functions below are the only place that translation
// happens.

import { supabase } from './supabaseClient.js';
import { DEFAULT_SPORT } from './sports.js';

// Rows from before supabase/sports.sql has been run count as football.
const sportOf = (row) => row.sport ?? DEFAULT_SPORT;

// Football is the database default, so it's left out of inserts. That way
// football keeps working even if the app goes live before sports.sql runs.
const sportColumn = (sport) => (sport && sport !== DEFAULT_SPORT ? { sport } : {});

// Supabase returns at most 1,000 rows per request and doesn't say when it
// stopped there. Volleyball saves every rally, so reading the plays of a
// dozen matches would silently lose some. This reads page after page, and
// splits long id lists so the request address doesn't get too long.
const PAGE = 1000;
const IDS_PER_REQUEST = 100;
async function fetchAllByIds(ids, buildQuery) {
  const rows = [];
  for (let i = 0; i < ids.length; i += IDS_PER_REQUEST) {
    const chunk = ids.slice(i, i + IDS_PER_REQUEST);
    for (let from = 0; ; from += PAGE) {
      const { data, error } = await buildQuery(chunk).order('id').range(from, from + PAGE - 1);
      if (error) throw error;
      rows.push(...data);
      if (data.length < PAGE) break;
    }
  }
  return rows;
}

// Lists take an optional sport id. Leave it out to get every sport.
const bySport = (sport) => (item) => !sport || item.sport === sport;

function fromTeamRow(r) {
  return { id: r.id, name: r.name, color: r.color, logo: r.logo, sport: sportOf(r), ownerId: r.owner_id, deletedAt: r.deleted_at ?? null, deletedBy: r.deleted_by ?? null };
}

function fromGameRow(r) {
  return {
    id: r.id,
    sport: sportOf(r),
    teamAId: r.team_a_id,
    teamBId: r.team_b_id,
    teamAName: r.team_a_name,
    teamBName: r.team_b_name,
    scoreA: r.score_a,
    scoreB: r.score_b,
    status: r.status,
    format: r.format ?? null,
    teamSize: r.team_size ?? null,
    setScores: r.set_scores ?? null,
    shareToken: r.share_token,
    ownerId: r.owner_id,
    deletedAt: r.deleted_at ?? null,
    deletedBy: r.deleted_by ?? null,
    fixtureId: r.fixture_id ?? null,
    divisionId: r.division_id ?? null,
    createdAt: r.created_at,
    kickoffAt: r.kickoff_at ?? r.created_at,
  };
}

function fromPlayRow(r) {
  return {
    id: r.id,
    gameId: r.game_id,
    side: r.side,
    type: r.type,
    subType: r.sub_type,
    primaryNumber: r.primary_number,
    secondaryNumber: r.secondary_number,
    primarySlotId: r.primary_slot_id,
    secondarySlotId: r.secondary_slot_id,
    points: r.points,
    sequence: r.sequence,
    isUndone: r.is_undone,
  };
}

function fromSlotRow(r) {
  return { id: r.id, teamId: r.team_id, personId: r.person_id, number: r.number, isCaptain: r.is_captain };
}

function fromPersonRow(r) {
  return { id: r.id, name: r.name };
}

// --- Teams ---------------------------------------------------------
// Teams in Recently Deleted are left out. Screens that only need a
// team's name for an old game pass includeDeleted, so past games keep
// showing the right name while a team is in Recently Deleted.
export async function listTeams({ includeDeleted = false, sport } = {}) {
  let query = supabase.from('teams').select('*').order('created_at');
  if (!includeDeleted) query = query.is('deleted_at', null);
  const { data, error } = await query;
  if (error) throw error;
  return data.map(fromTeamRow).filter(bySport(sport));
}

export async function insertTeam(name, sport) {
  const { data, error } = await supabase.from('teams').insert({ name, ...sportColumn(sport) }).select().single();
  if (error) throw error;
  return fromTeamRow(data);
}

export async function updateTeamName(teamId, name) {
  const { error } = await supabase.from('teams').update({ name }).eq('id', teamId);
  if (error) throw error;
}

export async function updateTeamLogo(teamId, logo) {
  const { error } = await supabase.from('teams').update({ logo }).eq('id', teamId);
  if (error) throw error;
}

// Only the account that created a team can delete it (database rule).
// When someone else's team is targeted, the database deletes nothing and
// reports no error, so check that a row actually went away.
// Deleting a team moves it to Recently Deleted (GM only screen) instead
// of erasing it. The database only lets the team's creator or a GM do
// this; when neither applies nothing changes and no error comes back, so
// check that a row was actually updated.
export async function deleteTeam(teamId) {
  const { data, error } = await supabase
    .from('teams')
    .update({ deleted_at: new Date().toISOString(), deleted_by: await currentUserId() })
    .eq('id', teamId)
    .is('deleted_at', null)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error('Only the account that created this team, or a GM, can delete it.');
  }
}

// --- People + roster slots -------------------------------------------
export async function listRosterSlots(teamId) {
  const { data, error } = await supabase.from('roster_slots').select('*, people(name, photo)').eq('team_id', teamId);
  if (error) throw error;
  return data.map((r) => ({ ...fromSlotRow(r), personName: r.people?.name ?? null, personPhoto: r.people?.photo ?? null }));
}

// ownerId: the team's owner. New players are saved under the team's owner
// (not whoever is adding them), so when a GM edits someone else's roster
// that team's owner still sees every player.
export async function insertRosterSlot({ teamId, number, personName, ownerId }) {
  const owner = ownerId ? { owner_id: ownerId } : {};
  let personId = null;
  if (personName) {
    const { data: person, error: personError } = await supabase.from('people').insert({ name: personName, ...owner }).select().single();
    if (personError) throw personError;
    personId = person.id;
  }
  const { data, error } = await supabase
    .from('roster_slots')
    .insert({ team_id: teamId, number, person_id: personId, ...owner })
    .select('*, people(name, photo)')
    .single();
  if (error) throw error;
  return { ...fromSlotRow(data), personName: data.people?.name ?? null, personPhoto: data.people?.photo ?? null };
}

export async function updatePersonPhoto(personId, photo) {
  const { error } = await supabase.from('people').update({ photo }).eq('id', personId);
  if (error) throw error;
}

export async function updateRosterSlot(slotId, { number, personId, personName }) {
  const { error } = await supabase.from('roster_slots').update({ number }).eq('id', slotId);
  if (error) throw error;
  if (personId && personName) {
    const { error: nameError } = await supabase.from('people').update({ name: personName }).eq('id', personId);
    if (nameError) throw nameError;
  }
}

export async function deleteRosterSlot(slotId) {
  const { error } = await supabase.from('roster_slots').delete().eq('id', slotId);
  if (error) throw error;
}

// --- Games -----------------------------------------------------------
export async function listGames() {
  const { data, error } = await supabase.from('games').select('*').is('deleted_at', null).order('kickoff_at', { ascending: false });
  if (error) throw error;
  return data.map(fromGameRow);
}

export async function getGame(gameId) {
  const { data, error } = await supabase.from('games').select('*').eq('id', gameId).single();
  if (error) throw error;
  return fromGameRow(data);
}

export async function insertGame({ teamAId, teamBId, teamAName, teamBName, kickoffAt, fixtureId = null, divisionId = null, sport, format, teamSize }) {
  const row = { team_a_id: teamAId, team_b_id: teamBId, team_a_name: teamAName, team_b_name: teamBName, ...sportColumn(sport) };
  if (kickoffAt) row.kickoff_at = kickoffAt;
  if (fixtureId) row.fixture_id = fixtureId;
  if (divisionId) row.division_id = divisionId;
  if (format) row.format = format;
  if (teamSize) row.team_size = teamSize;
  const { data, error } = await supabase
    .from('games')
    .insert(row)
    .select()
    .single();
  if (error) throw error;
  return fromGameRow(data);
}

export async function updateGameStatus(gameId, status, scoreA, scoreB, setScores = null) {
  const row = { status, score_a: scoreA, score_b: scoreB };
  if (setScores) row.set_scores = setScores;
  const { error } = await supabase.from('games').update(row).eq('id', gameId);
  if (error) throw error;
}

// Volleyball only, and only offered before the first point.
export async function updateGameFormat(gameId, format, teamSize) {
  const { error } = await supabase.from('games').update({ format, team_size: teamSize }).eq('id', gameId);
  if (error) throw error;
}

// Only used for games with an unregistered "Team 1"/"Team 2" side. Registered
// teams keep their name from Manage Teams.
export async function updateGameTeamName(gameId, side, name) {
  const column = side === 'A' ? 'team_a_name' : 'team_b_name';
  const { error } = await supabase.from('games').update({ [column]: name }).eq('id', gameId);
  if (error) throw error;
}

// --- Live sharing ------------------------------------------------------
// A share token is a long random string. Anyone holding the link can watch
// the game through get_shared_game() (supabase/live_sharing.sql); setting
// it back to null turns the link off.
function makeShareToken() {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export async function enableGameSharing(gameId) {
  const token = makeShareToken();
  const { error } = await supabase.from('games').update({ share_token: token }).eq('id', gameId);
  if (error) throw error;
  return token;
}

export async function disableGameSharing(gameId) {
  const { error } = await supabase.from('games').update({ share_token: null }).eq('id', gameId);
  if (error) throw error;
}

export async function getSharedGame(token) {
  const { data, error } = await supabase.rpc('get_shared_game', { p_token: token });
  if (error) throw error;
  return data; // null when the link is off, wrong, or the game was abandoned/rejected
}

export async function confirmGame(gameId) {
  const { error } = await supabase.from('games').update({ status: 'confirmed' }).eq('id', gameId);
  if (error) throw error;
}

export async function rejectGame(gameId) {
  const { error } = await supabase.from('games').update({ status: 'rejected' }).eq('id', gameId);
  if (error) throw error;
}

export async function listPendingGamesForTeam(teamId) {
  const { data, error } = await supabase
    .from('games')
    .select('*')
    .eq('status', 'pending_confirmation')
    .is('deleted_at', null)
    .or(`team_a_id.eq.${teamId},team_b_id.eq.${teamId}`);
  if (error) throw error;
  return data.map(fromGameRow);
}

export async function listActiveGames() {
  const { data, error } = await supabase.from('games').select('*').eq('status', 'active').is('deleted_at', null).order('kickoff_at', { ascending: false });
  if (error) throw error;
  return data.map(fromGameRow);
}

export async function listMyPendingGames() {
  const { data, error } = await supabase
    .from('games')
    .select('*')
    .eq('status', 'pending_confirmation')
    .is('deleted_at', null)
    .order('kickoff_at', { ascending: false });
  if (error) throw error;
  return data.map(fromGameRow);
}

// Deleting a game moves it (and its plays) to Recently Deleted instead
// of erasing it. Allowed for the game's creator and for GMs.
export async function deleteGame(gameId) {
  const { data, error } = await supabase
    .from('games')
    .update({ deleted_at: new Date().toISOString(), deleted_by: await currentUserId() })
    .eq('id', gameId)
    .is('deleted_at', null)
    .select('id');
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error('Only the account that created this game, or a GM, can delete it.');
  }
}

// --- Recently Deleted (GM only) -------------------------------------
const KEEP_DAYS = 30;

async function currentUserId() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.id ?? null;
}

export async function listRecentlyDeleted() {
  const [teams, games] = await Promise.all([
    supabase.from('teams').select('*').not('deleted_at', 'is', null).order('deleted_at', { ascending: false }),
    supabase.from('games').select('*').not('deleted_at', 'is', null).order('deleted_at', { ascending: false }),
  ]);
  if (teams.error) throw teams.error;
  if (games.error) throw games.error;
  return { teams: teams.data.map(fromTeamRow), games: games.data.map(fromGameRow) };
}

export async function restoreTeam(teamId) {
  const { error } = await supabase.from('teams').update({ deleted_at: null, deleted_by: null }).eq('id', teamId);
  if (error) throw error;
}

export async function restoreGame(gameId) {
  const { error } = await supabase.from('games').update({ deleted_at: null, deleted_by: null }).eq('id', gameId);
  if (error) throw error;
}

// Erase for good. A team takes its roster with it; a game takes its plays.
export async function eraseTeam(teamId) {
  const { error } = await supabase.from('teams').delete().eq('id', teamId).not('deleted_at', 'is', null);
  if (error) throw error;
}

export async function eraseGame(gameId) {
  const { error } = await supabase.from('games').delete().eq('id', gameId).not('deleted_at', 'is', null);
  if (error) throw error;
}

// Anything in Recently Deleted for more than 30 days is erased.
export async function eraseExpired() {
  const cutoff = new Date(Date.now() - KEEP_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const [teams, games] = await Promise.all([
    supabase.from('teams').delete().lt('deleted_at', cutoff),
    supabase.from('games').delete().lt('deleted_at', cutoff),
  ]);
  if (teams.error) throw teams.error;
  if (games.error) throw games.error;
}

export const RECENTLY_DELETED_DAYS = KEEP_DAYS;

export async function abandonGame(gameId) {
  const { error } = await supabase.from('games').update({ status: 'abandoned' }).eq('id', gameId);
  if (error) throw error;
}

export async function listConfirmedGames({ sport } = {}) {
  const { data, error } = await supabase.from('games').select('*').eq('status', 'confirmed').is('deleted_at', null).order('kickoff_at', { ascending: false });
  if (error) throw error;
  return data.map(fromGameRow).filter(bySport(sport));
}

// --- Plays -------------------------------------------------------------
export async function listPlays(gameId) {
  const { data, error } = await supabase.from('plays').select('*').eq('game_id', gameId).order('sequence');
  if (error) throw error;
  return data.map(fromPlayRow);
}

export async function listPlaysForGames(gameIds) {
  const rows = await fetchAllByIds(gameIds, (ids) => supabase.from('plays').select('*').in('game_id', ids).eq('is_undone', false));
  return rows.map(fromPlayRow);
}

export async function insertPlay({ gameId, side, type, subType = null, primaryNumber, secondaryNumber = null, points = 0 }) {
  const { data, error } = await supabase
    .from('plays')
    .insert({
      game_id: gameId,
      side,
      type,
      sub_type: subType,
      primary_number: primaryNumber,
      secondary_number: secondaryNumber,
      points,
      sequence: Date.now(),
    })
    .select()
    .single();
  if (error) throw error;
  return fromPlayRow(data);
}

export async function undoPlay(playId) {
  const { error } = await supabase.from('plays').update({ is_undone: true }).eq('id', playId);
  if (error) throw error;
}

// --- Leagues, seasons, divisions, fixtures --------------------------
// Everyone logged in can read these; only the GM can change them
// (enforced by the database, see supabase/leagues.sql).
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const SEASON_NAMES = ['Winter', 'Spring', 'Summer', 'Fall'];
export const CATEGORIES = ['Mix', 'Men', 'Women'];
export const STAGES = { regular: 'Regular season', playoffs: 'Playoffs', final: 'Final' };

export function divisionLabel(d) {
  return d ? `${WEEKDAYS[d.weekday]} ${d.category} ${d.level}` : '';
}

const fromLeagueRow = (r) => ({ id: r.id, name: r.name, sport: sportOf(r) });
const fromSeasonRow = (r) => ({ id: r.id, leagueId: r.league_id, name: r.name, year: r.year });
const fromDivisionRow = (r) => ({
  id: r.id, seasonId: r.season_id, weekday: r.weekday, category: r.category, level: r.level,
  timeSlots: r.time_slots || [], field: r.field || '',
  completedAt: r.completed_at || null, championTeamId: r.champion_team_id || null, championName: r.champion_name || null,
});
const fromFixtureRow = (r) => ({
  id: r.id, divisionId: r.division_id, week: r.week, kickoffAt: r.kickoff_at, field: r.field || '',
  teamAId: r.team_a_id, teamBId: r.team_b_id, teamAName: r.team_a_name, teamBName: r.team_b_name, status: r.status,
  stage: r.stage || 'regular',
});

// Leagues with their seasons and divisions, in one go, for setup screens,
// filters and labels.
export async function listLeagueTree({ sport } = {}) {
  const [l, s, d] = await Promise.all([
    supabase.from('leagues').select('*').order('name'),
    supabase.from('seasons').select('*').order('year', { ascending: false }).order('created_at', { ascending: false }),
    supabase.from('divisions').select('*').order('weekday'),
  ]);
  for (const res of [l, s, d]) if (res.error) throw res.error;
  const divisions = d.data.map(fromDivisionRow);
  const seasons = s.data.map(fromSeasonRow).map((x) => ({ ...x, divisions: divisions.filter((y) => y.seasonId === x.id) }));
  return l.data.map(fromLeagueRow).filter(bySport(sport)).map((x) => ({ ...x, seasons: seasons.filter((y) => y.leagueId === x.id) }));
}

// Flat lookup: divisionId -> { label, league, season }
export function divisionIndex(tree) {
  const idx = {};
  for (const l of tree) for (const s of l.seasons) for (const d of s.divisions) {
    idx[d.id] = { ...d, label: divisionLabel(d), league: l.name, sport: l.sport, season: `${s.name} ${s.year}`, seasonId: s.id, leagueId: l.id };
  }
  return idx;
}

export async function insertLeague(name, sport) {
  const { data, error } = await supabase.from('leagues').insert({ name: name.trim(), ...sportColumn(sport) }).select().single();
  if (error) throw error;
  return fromLeagueRow(data);
}

export async function deleteLeague(id) {
  const { error } = await supabase.from('leagues').delete().eq('id', id);
  if (error) throw error;
}

export async function insertSeason({ leagueId, name, year }) {
  const { data, error } = await supabase
    .from('seasons')
    .insert({ league_id: leagueId, name, year })
    .select().single();
  if (error) throw error;
  return fromSeasonRow(data);
}

export async function deleteSeason(id) {
  const { error } = await supabase.from('seasons').delete().eq('id', id);
  if (error) throw error;
}

export async function insertDivision({ seasonId, weekday, category, level, timeSlots, field }) {
  const { data, error } = await supabase
    .from('divisions')
    .insert({ season_id: seasonId, weekday, category, level: level.trim(), time_slots: timeSlots, field: field || null })
    .select().single();
  if (error) throw error;
  return fromDivisionRow(data);
}

export async function updateDivision(id, { timeSlots, field }) {
  const { error } = await supabase.from('divisions').update({ time_slots: timeSlots, field: field || null }).eq('id', id);
  if (error) throw error;
}

// Finish a division and name its champion; reopen undoes it.
export async function completeDivision(id, championTeamId, championName) {
  const { error } = await supabase
    .from('divisions')
    .update({ completed_at: new Date().toISOString(), champion_team_id: championTeamId, champion_name: championName })
    .eq('id', id);
  if (error) throw error;
}

export async function reopenDivision(id) {
  const { error } = await supabase
    .from('divisions')
    .update({ completed_at: null, champion_team_id: null, champion_name: null })
    .eq('id', id);
  if (error) throw error;
}

export async function deleteDivision(id) {
  const { error } = await supabase.from('divisions').delete().eq('id', id);
  if (error) throw error;
}

export async function listDivisionTeamIds(divisionId) {
  const { data, error } = await supabase.from('division_teams').select('team_id').eq('division_id', divisionId);
  if (error) throw error;
  return data.map((r) => r.team_id);
}

export async function setDivisionTeam(divisionId, teamId, enrolled) {
  const q = enrolled
    ? supabase.from('division_teams').insert({ division_id: divisionId, team_id: teamId })
    : supabase.from('division_teams').delete().eq('division_id', divisionId).eq('team_id', teamId);
  const { error } = await q;
  if (error && error.code !== '23505') throw error;
}

export async function listFixtures(divisionId) {
  const { data, error } = await supabase.from('fixtures').select('*').eq('division_id', divisionId).order('week').order('kickoff_at');
  if (error) throw error;
  return data.map(fromFixtureRow);
}

export async function insertFixtures(rows) {
  const { error } = await supabase.from('fixtures').insert(rows.map((f) => ({
    division_id: f.divisionId, week: f.week, stage: f.stage || 'regular', kickoff_at: f.kickoffAt, field: f.field || null,
    team_a_id: f.teamAId, team_b_id: f.teamBId, team_a_name: f.teamAName, team_b_name: f.teamBName,
  })));
  if (error) throw error;
}

export async function updateFixture(id, changes) {
  const row = {};
  if ('status' in changes) row.status = changes.status;
  if ('kickoffAt' in changes) row.kickoff_at = changes.kickoffAt;
  if ('field' in changes) row.field = changes.field || null;
  const { error } = await supabase.from('fixtures').update(row).eq('id', id);
  if (error) throw error;
}

export async function deleteFixture(id) {
  const { error } = await supabase.from('fixtures').delete().eq('id', id);
  if (error) throw error;
}

// Fixtures between two moments, with each one's game (if started). A
// fixture's sport comes from the league its division belongs to.
export async function listFixturesBetween(from, to, { sport } = {}) {
  const { data, error } = await supabase.rpc('list_fixtures_between', { p_from: from.toISOString(), p_to: to.toISOString() });
  if (error) throw error;
  if (data.length === 0) return [];
  const divisions = divisionIndex(await listLeagueTree());
  return data.map((r) => ({
    sport: divisions[r.division_id]?.sport ?? DEFAULT_SPORT,
    id: r.id, divisionId: r.division_id, week: r.week, stage: r.stage || 'regular', kickoffAt: r.kickoff_at, field: r.field || '', status: r.status,
    teamAId: r.team_a_id, teamBId: r.team_b_id, teamAName: r.team_a_name, teamBName: r.team_b_name,
    teamALogo: r.team_a_logo, teamBLogo: r.team_b_logo,
    divisionLabel: r.division_label, leagueName: r.league_name, seasonLabel: r.season_label,
    gameId: r.game_id, gameStatus: r.game_status, gameScoreA: r.game_score_a, gameScoreB: r.game_score_b,
  })).filter(bySport(sport));
}

// Starts the game for a fixture. If someone already started it, the
// database refuses (one game per fixture) and this says so.
export async function startFixtureGame(f) {
  try {
    return await insertGame({
      teamAId: f.teamAId, teamBId: f.teamBId, teamAName: f.teamAName, teamBName: f.teamBName,
      kickoffAt: f.kickoffAt, fixtureId: f.id, divisionId: f.divisionId, sport: f.sport,
    });
  } catch (err) {
    if (err.code === '23505') throw new Error('Someone already started tracking this game.');
    throw err;
  }
}

// Last logged play per game, for the GM's Live now screen.
export async function lastPlayTimes(gameIds) {
  const data = await fetchAllByIds(gameIds, (ids) => supabase.from('plays').select('id, game_id, created_at').in('game_id', ids));
  const out = {};
  for (const r of data) if (!out[r.game_id] || r.created_at > out[r.game_id]) out[r.game_id] = r.created_at;
  return out;
}
