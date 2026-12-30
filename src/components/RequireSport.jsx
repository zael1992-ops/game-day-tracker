import { Navigate, useLocation } from 'react-router-dom';
import { useSport } from '../lib/SportContext.jsx';

// Wraps any route that shows one sport at a time. If none has been picked
// on this phone yet, asks first, then continues to where they were going.
export default function RequireSport({ children }) {
  const { sportId } = useSport();
  const { pathname } = useLocation();
  if (!sportId) return <Navigate to="/sport" replace state={{ from: pathname }} />;
  return children;
}
