import { Link, NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../context/AuthContext.jsx';

export default function Layout() {
  const { user, isIt, signOut } = useAuth();
  const navigate = useNavigate();

  return (
    <>
      <a className="skip-link" href="#main">Skip to main content</a>
      <header className="site-header">
        <div className="container header-inner">
          <Link className="brand" to="/">
            <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
            <span className="brand-name">SignalMap</span>
          </Link>
          <nav aria-label="Primary">
            <ul className="nav-list">
              <li><NavLink to="/" end>Map &amp; issues</NavLink></li>
              <li><NavLink to="/report/new">Report</NavLink></li>
              <li><NavLink to="/summary">Summary</NavLink></li>
              {user ? (
                <li className="nav-user">
                  <span className="user-chip" title={user.email}>
                    {user.name.split(' ')[0]}
                    <span className="role-tag" data-role={user.role}>{isIt ? 'IT' : 'Reporter'}</span>
                  </span>
                  <button type="button" className="btn btn-ghost btn-small" onClick={() => { signOut(); navigate('/'); }}>
                    Sign out
                  </button>
                </li>
              ) : (
                <li><NavLink to="/login">Sign in</NavLink></li>
              )}
            </ul>
          </nav>
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        <Outlet />
      </main>

      <footer className="site-footer">
        <div className="container">
          <p>SignalMap · CS-344 Web Engineering, Assignment 3 · React, Express and MongoDB. Sample data is fictional.</p>
        </div>
      </footer>
    </>
  );
}
