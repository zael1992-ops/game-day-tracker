// The one place that knows scoring and stats depend on the sport. Screens
// call these with the game's own sport and don't need to know the rules.
import * as football from './statsHelpers.js';
import * as volleyball from './volleyball.js';

export const VOLLEYBALL = 'beach_volleyball';
const isVolley = (sport) => sport === VOLLEYBALL;

// Score of a game from its plays.
//   A, B: the headline score
//   setScores: saved with the finished game (volleyball only)
//   detail: extra line for live lists, like "Set 2: 14-11"
export function gameScore(game, plays) {
  if (isVolley(game.sport)) {
    const s = volleyball.matchScore(plays, game.format);
    const cur = s.setScores[s.setNumber - 1] || { A: 0, B: 0 };
    return { A: s.A, B: s.B, setScores: s.setScores, detail: s.single ? '' : `Set ${s.setNumber}: ${cur.A}-${cur.B}` };
  }
  const sum = (side) => plays.filter((p) => !p.isUndone && p.side === side).reduce((t, p) => t + p.points, 0);
  return { A: sum('A'), B: sum('B'), setScores: null, detail: '' };
}

// Set-by-set line for a finished game. Empty for football.
export function finalDetail(game) {
  return isVolley(game.sport) ? volleyball.setsLine(game.setScores, game.format) : '';
}

// Stat rows for one side of one game, best first.
export function gameRows(sport, plays, side) {
  const rows = isVolley(sport)
    ? Object.values(volleyball.tally(plays, () => side))
    : football.tallyGame(plays.filter((p) => p.side === side && !p.isUndone));
  return rows.sort((a, b) => b.points - a.points);
}

// jersey number -> totals for one team across many games.
export function teamTotals(sport, games, plays, teamId) {
  if (!isVolley(sport)) return football.buildTeamTotals(games, plays, teamId);
  const sides = {};
  for (const g of games) {
    if (g.teamAId === teamId) sides[g.id] = 'A';
    else if (g.teamBId === teamId) sides[g.id] = 'B';
  }
  return volleyball.tally(plays.filter((p) => sides[p.gameId]), (p) => sides[p.gameId]);
}

export function emptyRow(sport) {
  return isVolley(sport)
    ? { ...volleyball.EMPTY_ROW }
    : { td: 0, passTD: 0, ints: 0, sacks: 0, safeties: 0, conversions: 0, points: 0 };
}

const FOOTBALL_COLUMNS = [
  { key: 'points', label: 'PTS', full: 'Points' },
  { key: 'td', label: 'TD', full: 'Touchdowns' },
  { key: 'passTD', label: 'PTD', full: 'Pass TDs thrown' },
  { key: 'ints', label: 'INT', full: 'Interceptions' },
  { key: 'sacks', label: 'SCK', full: 'Sacks' },
  { key: 'safeties', label: 'SAF', full: 'Safeties' },
  { key: 'conversions', label: 'CNV', full: 'Conversions' },
];
const VOLLEYBALL_COLUMNS = [
  { key: 'points', label: 'PTS', full: 'Points' },
  { key: 'kills', label: 'K', full: 'Kills' },
  { key: 'aces', label: 'ACE', full: 'Aces' },
  { key: 'blocks', label: 'BLK', full: 'Blocks' },
  { key: 'errors', label: 'ERR', full: 'Errors' },
];
export function statColumns(sport) {
  return isVolley(sport) ? VOLLEYBALL_COLUMNS : FOOTBALL_COLUMNS;
}

// "8 pts, 5 kills, 2 aces": only what actually happened.
export function describeRow(sport, row) {
  if (!isVolley(sport)) return football.describeTeamRow(row);
  const part = (n, word) => (n ? `${n} ${word}${n === 1 ? '' : 's'}` : null);
  return [part(row.points, 'pt'), part(row.kills, 'kill'), part(row.aces, 'ace'), part(row.blocks, 'block'), part(row.errors, 'error')]
    .filter(Boolean).join(', ') || 'No stats yet';
}
