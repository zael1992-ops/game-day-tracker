// Every sport the app knows about, in the order the picker shows them.
// `id` is what gets saved in the database (teams, games and leagues each
// have a `sport` column, see supabase/sports.sql), so never change an id
// once it's live.
//
// `available: false` shows the sport as "Coming soon" and keeps it from
// being picked. Flip it to true only when its scoring screen is ready.
export const DEFAULT_SPORT = 'flag_football';

export const SPORTS = [
  { id: 'flag_football', name: 'Flag Football', available: true, startWord: 'Kickoff', fieldWord: 'Field' },
  { id: 'beach_volleyball', name: 'Beach Volleyball', available: true, startWord: 'Start', fieldWord: 'Court' },
];

export const availableSports = SPORTS.filter((s) => s.available);

export function getSport(id) {
  return SPORTS.find((s) => s.id === id) || null;
}

// Words that change with the sport: "Kickoff" or "Start", "Field" or "Court".
export const startWord = (id) => getSport(id)?.startWord || 'Kickoff';
export const fieldWord = (id) => getSport(id)?.fieldWord || 'Field';

export function isAvailable(id) {
  return availableSports.some((s) => s.id === id);
}
