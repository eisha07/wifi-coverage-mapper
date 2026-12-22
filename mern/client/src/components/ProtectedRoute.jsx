import { Navigate, useLocation } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';
import { AsyncState } from './ui.jsx';

/** Sends signed-out visitors to /login and brings them back afterwards. `role` restricts to one role. */
export default function ProtectedRoute({ role, children }) {
  const { user, checking } = useAuth();
  const location = useLocation();
  if (checking) return <div className="container section"><AsyncState loading loadingText="Checking your session…" /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  if (role && user.role !== role) {
    return (
      <div className="container section">
        <AsyncState empty emptyTitle="Not allowed" emptyText="Your account doesn't have access to this page." />
      </div>
    );
  }
  return children;
}
