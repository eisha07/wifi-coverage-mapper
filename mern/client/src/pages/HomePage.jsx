import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { api, describeError } from '../lib/api.js';
import { useApi, useDebounced } from '../lib/useApi.js';
import { plural } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import CampusMap from '../components/CampusMap.jsx';
import StatsBar from '../components/StatsBar.jsx';
import Filters, { DEFAULT_FILTERS } from '../components/Filters.jsx';
import IssueCard from '../components/IssueCard.jsx';
import { AsyncState, Message } from '../components/ui.jsx';

const PAGE_SIZE = 12;

export default function HomePage() {
  const { user, isIt } = useAuth();
  // Filters live in the URL, so a filtered view can be bookmarked and the Back button works.
  const [params, setParams] = useSearchParams();
  const filters = { ...DEFAULT_FILTERS, ...Object.fromEntries(params) };
  const page = Math.max(1, Number(params.get('page')) || 1);
  const q = useDebounced(filters.q, 300);
  const [message, setMessage] = useState({ text: '', tone: 'info' });
  const [busyId, setBusyId] = useState(null);

  const setFilters = (next, keepPage = false) => {
    const clean = Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== DEFAULT_FILTERS[k] && k !== 'page'));
    if (keepPage && next.page > 1) clean.page = String(next.page);
    setParams(clean, { replace: true });
  };

  const summary = useApi((signal) => api('/reports/summary', { signal }), []);
  const list = useApi(
    (signal) => api('/reports', {
      signal,
      query: {
        q, building: filters.building, type: filters.type, status: filters.status, sort: filters.sort, page, limit: PAGE_SIZE,
        mine: user && filters.scope === 'mine' ? 'true' : undefined,
        assigned: isIt && filters.scope === 'assigned' ? 'me' : undefined,
      },
    }),
    [q, filters.building, filters.type, filters.status, filters.sort, filters.scope, page, user?.id, isIt],
  );

  const refresh = () => Promise.all([list.reload({ silent: true }), summary.reload({ silent: true })]);

  async function act(report, fn, okText) {
    setBusyId(report.id);
    setMessage({ text: 'Saving…', tone: 'info' });
    try {
      await fn();
      setMessage({ text: okText, tone: 'success' });
    } catch (err) {
      setMessage({ text: describeError(err), tone: 'error' });
    }
    await refresh();
    setBusyId(null);
  }

  const onConfirm = (r) => act(r, () => api(`/reports/${r.id}/confirm`, { method: 'POST' }), `Added your confirmation to “${r.spot}”.`);
  const onDelete = (r) => {
    if (!window.confirm(`Delete the report for “${r.spot}”? This cannot be undone.`)) return;
    act(r, () => api(`/reports/${r.id}`, { method: 'DELETE' }), 'Report deleted.');
  };

  const data = list.data;
  const filtered = JSON.stringify({ ...filters, page: undefined }) !== JSON.stringify({ ...DEFAULT_FILTERS, page: undefined });

  return (
    <>
      <section className="hero" aria-labelledby="hero-title">
        <div className="container hero-inner">
          <div className="hero-copy">
            <p className="eyebrow">Campus WiFi Coverage Issue Mapper</p>
            <h1 id="hero-title">Find the dead zones. Fix the WiFi.</h1>
            <p className="lead">
              Students and staff log weak, slow or failing WiFi spots in under a minute. Reports are scored, grouped by
              building and shown on a heat map, and IT support triages them right here.
            </p>
            <p className="hero-actions">
              <Link className="btn btn-primary" to="/report/new">Report a problem</Link>
              <Link className="btn btn-ghost" to="/summary">See the summary</Link>
            </p>
          </div>
          {summary.error
            ? <AsyncState error={summary.error} onRetry={summary.reload} />
            : <StatsBar summary={summary.data} loading={summary.loading} />}
        </div>
      </section>

      <section id="map" className="section" aria-labelledby="map-title">
        <div className="container">
          <header className="section-head">
            <h2 id="map-title">Campus coverage map</h2>
            <p>Each tile is a building, coloured by its worst active issue. Select a tile to filter the issue list.</p>
          </header>
          <CampusMap buildings={summary.data?.buildings} selected={filters.building}
            onSelect={(building) => setFilters({ ...filters, building })} />
        </div>
      </section>

      <section id="issues" className="section section-alt" aria-labelledby="issues-title">
        <div className="container">
          <header className="section-head">
            <h2 id="issues-title">Reported issues</h2>
            <p>Search, filter and sort reports. {user ? 'Confirm ones you’ve experienced too.' : 'Sign in to confirm or file reports.'}</p>
          </header>
          <div className="issues-layout">
            <Filters filters={filters} onChange={(f) => setFilters(f)} signedIn={Boolean(user)} isIt={isIt} />
            <div className="results">
              <p className="result-count" aria-live="polite">
                {list.loading ? 'Loading…' : data ? `Showing ${data.reports.length} of ${plural(data.total, 'report')}` : ''}
              </p>
              <Message tone={message.tone}>{message.text}</Message>
              <AsyncState
                loading={list.loading && !data}
                error={list.error}
                onRetry={list.reload}
                empty={data?.reports.length === 0}
                emptyTitle={filtered ? 'No matching reports' : 'No reports yet'}
                emptyText={filtered
                  ? (filters.q ? `Nothing matches “${filters.q}” with the current filters.` : 'No reports match the current filters.')
                  : 'There are no WiFi reports yet. File the first one!'}
                emptyAction={filtered
                  ? <button type="button" className="btn btn-primary btn-small" onClick={() => setFilters(DEFAULT_FILTERS)}>Clear filters</button>
                  : <Link className="btn btn-primary btn-small" to="/report/new">Report a problem</Link>}
              >
                <ul className="issue-list" aria-busy={list.loading || undefined}>
                  {data?.reports.map((r) => (
                    <IssueCard key={r.id} report={r} busy={busyId === r.id} onConfirm={onConfirm} onDelete={onDelete} signedIn={Boolean(user)} />
                  ))}
                </ul>
                {data && data.pages > 1 && (
                  <nav className="pager" aria-label="Pages">
                    <button type="button" className="btn btn-ghost btn-small" disabled={page <= 1}
                      onClick={() => setFilters({ ...filters, page: page - 1 }, true)}>Previous</button>
                    <span>Page {page} of {data.pages}</span>
                    <button type="button" className="btn btn-ghost btn-small" disabled={page >= data.pages}
                      onClick={() => setFilters({ ...filters, page: page + 1 }, true)}>Next</button>
                  </nav>
                )}
              </AsyncState>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
