// Beach volleyball scoring.
//
// Nothing about the score is saved while a match is on. Only the rallies
// are, and replay() works out the sets, the server and side switches from
// them. That's why undo is safe: remove the last rally and replay again.
//
// Play types (see insertPlay in dataStore.js):
//   KILL, ACE, BLOCK  1 point. side and primaryNumber made the play.
//   OPP_ERROR         1 point for side. primaryNumber is the player on the
//                     OTHER team who made the error.
//   SERVE_FIRST       0 points. side serves first in the set about to start.
// primaryNumber is null when the tracker didn't know who it was.
export const RALLY_TYPES = ['KILL', 'ACE', 'BLOCK', 'OPP_ERROR'];

// sets: points needed to win each set. Every set is won by 2, no cap.
export const FORMATS = [
  { id: 'best_of_3', name: 'Best of 3 (21, 21, 15)', sets: [21, 21, 15] },
  { id: 'one_21', name: '1 set to 21', sets: [21] },
  { id: 'one_28', name: '1 set to 28', sets: [28] },
];
export const DEFAULT_FORMAT = 'best_of_3';
export const TEAM_SIZES = [2, 3, 4];
export const DEFAULT_TEAM_SIZE = 2;

export function getFormat(id) {
  return FORMATS.find((f) => f.id === id) || FORMATS[0];
}

const other = (side) => (side === 'A' ? 'B' : 'A');
const isRally = (p) => RALLY_TYPES.includes(p.type);

export function replay(plays, formatId) {
  const targets = getFormat(formatId).sets;
  const setsToWin = Math.floor(targets.length / 2) + 1;
  const sets = [{ A: 0, B: 0, winner: null }];
  const won = { A: 0, B: 0 };
  const after = {}; // play id -> score right after that rally
  let server = null;
  let serverChosen = false;
  let winner = null;
  let switchSides = false;
  let lastRallyId = null;

  const live = plays.filter((p) => !p.isUndone).sort((a, b) => a.sequence - b.sequence);
  for (const p of live) {
    if (winner) break;
    const set = sets[sets.length - 1];
    const total = set.A + set.B;

    if (p.type === 'SERVE_FIRST') {
      if (total === 0) {
        server = p.side;
        serverChosen = true;
      }
      continue;
    }
    if (!isRally(p)) continue;

    set[p.side] += 1;
    server = p.side; // whoever wins the rally serves next
    lastRallyId = p.id;
    after[p.id] = { set: sets.length, A: set.A, B: set.B };

    const target = targets[sets.length - 1];
    const setOver = set[p.side] >= target && set[p.side] - set[other(p.side)] >= 2;
    // Every 7 points, or every 5 in a set to 15.
    switchSides = !setOver && (total + 1) % (target > 15 ? 7 : 5) === 0;

    if (setOver) {
      set.winner = p.side;
      won[p.side] += 1;
      if (won[p.side] === setsToWin) {
        winner = p.side;
      } else {
        sets.push({ A: 0, B: 0, winner: null });
        server = null;
        serverChosen = false;
      }
    }
  }

  const current = sets[sets.length - 1];
  return {
    sets,
    current,
    won,
    winner,
    server,
    serverChosen,
    switchSides,
    lastRallyId,
    after,
    setNumber: sets.length,
    setCount: targets.length,
    betweenSets: !winner && current.A + current.B === 0,
  };
}

// Undoing the last rally also removes any "serves first" picked after it,
// since that belonged to a set that may no longer have started.
export function idsToUndo(plays, lastRallyId) {
  const last = plays.find((p) => p.id === lastRallyId);
  if (!last) return [];
  return plays
    .filter((p) => !p.isUndone && (p.id === last.id || (p.type === 'SERVE_FIRST' && p.sequence > last.sequence)))
    .map((p) => p.id);
}

// Sets with at least one point, as saved on the finished game.
const playedSets = (sets) => sets.filter((s) => s.A + s.B > 0).map(({ A, B }) => ({ A, B }));

// The headline score is sets won, or points when the match is one set.
export function matchScore(plays, formatId) {
  const r = replay(plays, formatId);
  const single = r.setCount === 1;
  return {
    A: single ? r.current.A : r.won.A,
    B: single ? r.current.B : r.won.B,
    setScores: playedSets(r.sets),
    setNumber: r.setNumber,
    single,
  };
}

// "21-18, 17-21, 15-12". Empty for one set, where it'd repeat the score.
export function setsLine(setScores, formatId) {
  if (!setScores?.length || getFormat(formatId).sets.length === 1) return '';
  return setScores.map((s) => `${s.A}-${s.B}`).join(', ');
}

// --- Stats -----------------------------------------------------------
export const EMPTY_ROW = { points: 0, kills: 0, aces: 0, blocks: 0, errors: 0 };
const STAT_KEY = { KILL: 'kills', ACE: 'aces', BLOCK: 'blocks' };

// One row per player on `sideOf(play)`. Pass every play of the game(s),
// from both teams: a player's errors are saved on the other team's points.
export function tally(plays, sideOf) {
  const rows = {};
  const row = (n) => (rows[n] ||= { number: n, ...EMPTY_ROW });
  for (const p of plays) {
    if (p.isUndone || !p.primaryNumber || !isRally(p)) continue;
    const mine = sideOf(p) === p.side;
    if (p.type === 'OPP_ERROR') {
      if (!mine) row(p.primaryNumber).errors += 1;
    } else if (mine) {
      const r = row(p.primaryNumber);
      r[STAT_KEY[p.type]] += 1;
      r.points += p.points;
    }
  }
  return rows;
}
