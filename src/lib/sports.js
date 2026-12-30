// Every sport the app knows about, in the order the picker shows them.
// `id` is what gets saved in the database (teams, games and leagues each
// have a `sport` column, see supabase/sports.sql), so never change an id
// once it's live.
//
// `available: false` shows the sport as "Coming soon" and keeps it from
// being picked. Flip it to true only when its scoring screen is ready.
export const DEFAULT_SPORT = 'flag_football';

export const SPORTS = [
  { id: 'flag_football', name: 'Flag Football', available: true },
  { id: 'beach_volleyball', name: 'Beach Volleyball', available: false },
];

export const availableSports = SPORTS.filter((s) => s.available);

export function getSport(id) {
  return SPORTS.find((s) => s.id === id) || null;
}

export function isAvailable(id) {
  return availableSports.some((s) => s.id === id);
}
