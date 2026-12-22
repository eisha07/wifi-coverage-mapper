import { BUILDINGS, ISSUE_TYPES } from '../lib/constants.js';

export const DEFAULT_FILTERS = { q: '', building: 'all', type: 'all', status: 'active', sort: 'severity', scope: 'all' };

export default function Filters({ filters, onChange, signedIn, isIt }) {
  const set = (key) => (e) => onChange({ ...filters, [key]: e.target.value });
  return (
    <form className="card filters" role="search" aria-label="Filter issues" onSubmit={(e) => e.preventDefault()}
      onReset={(e) => { e.preventDefault(); onChange(DEFAULT_FILTERS); }}>
      <div className="field">
        <label htmlFor="search">Search</label>
        <input id="search" type="search" maxLength={60} placeholder="Room, building or note" value={filters.q} onChange={set('q')} />
      </div>
      {signedIn && (
        <div className="field">
          <label htmlFor="filter-scope">Show</label>
          <select id="filter-scope" value={filters.scope} onChange={set('scope')}>
            <option value="all">Everyone&apos;s reports</option>
            <option value="mine">My reports</option>
            {isIt && <option value="assigned">Assigned to me</option>}
          </select>
        </div>
      )}
      <div className="field">
        <label htmlFor="filter-building">Building</label>
        <select id="filter-building" value={filters.building} onChange={set('building')}>
          <option value="all">All buildings</option>
          {BUILDINGS.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="filter-type">Issue type</label>
        <select id="filter-type" value={filters.type} onChange={set('type')}>
          <option value="all">All types</option>
          {Object.entries(ISSUE_TYPES).map(([id, t]) => <option key={id} value={id}>{t.label}</option>)}
        </select>
      </div>
      <div className="field">
        <label htmlFor="filter-status">Status</label>
        <select id="filter-status" value={filters.status} onChange={set('status')}>
          <option value="active">Open + in progress</option>
          <option value="open">Open</option>
          <option value="in-progress">In progress</option>
          <option value="resolved">Resolved</option>
          <option value="all">All</option>
        </select>
      </div>
      <div className="field">
        <label htmlFor="sort">Sort by</label>
        <select id="sort" value={filters.sort} onChange={set('sort')}>
          <option value="severity">Highest severity</option>
          <option value="newest">Newest first</option>
          <option value="confirms">Most confirmed</option>
          <option value="speed">Slowest speed</option>
        </select>
      </div>
      <div className="filter-actions">
        <button type="reset" className="btn btn-ghost btn-small">Clear filters</button>
      </div>
    </form>
  );
}
