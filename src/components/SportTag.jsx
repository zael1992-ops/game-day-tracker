import { availableSports, getSport } from '../lib/sports.js';

// Small sport label for lists that mix sports (Games in progress, Pending
// review, Live now, Recently deleted). Hidden while there's only one
// sport to play, since every card would say the same thing.
export default function SportTag({ sport }) {
  if (availableSports.length < 2) return null;
  return <span className="league-tag friendly">{getSport(sport)?.name || sport}</span>;
}
