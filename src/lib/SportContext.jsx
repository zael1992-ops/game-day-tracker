import { createContext, useContext, useEffect, useState } from 'react';
import { getSport, isAvailable } from './sports.js';

const SportContext = createContext(null);
const KEY = 'gday_sport';

function readSaved() {
  try {
    const saved = localStorage.getItem(KEY);
    return isAvailable(saved) ? saved : null;
  } catch {
    return null; // storage blocked: just ask again next time
  }
}

// Which sport the app is showing. Remembered on this phone, so people
// only pick once. sportId is null until they do.
//
// This is only for lists and for creating new things. A screen showing
// one game should use that game's own `sport`, since the game may not
// match the sport that's selected.
export function SportProvider({ children }) {
  const [sportId, setSportId] = useState(readSaved);

  // Lets tokens.css change the photo behind the hero screens per sport.
  useEffect(() => {
    if (sportId) document.documentElement.dataset.sport = sportId;
    else delete document.documentElement.dataset.sport;
  }, [sportId]);

  function chooseSport(id) {
    if (!isAvailable(id)) return;
    setSportId(id);
    try {
      localStorage.setItem(KEY, id);
    } catch {
      // Still works for this visit, it just won't be remembered.
    }
  }

  return (
    <SportContext.Provider value={{ sportId, sport: getSport(sportId), chooseSport }}>
      {children}
    </SportContext.Provider>
  );
}

export function useSport() {
  return useContext(SportContext);
}
