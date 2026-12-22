import { Link } from 'react-router';
import { DEVICES, ISSUE_TYPES } from '../lib/constants.js';
import { buildingName, floorLabel, plural, timeAgo } from '../lib/format.js';
import { Badge, SignalBars } from './ui.jsx';

/**
 * One report in the list. Buttons appear only when the server says this viewer may use them (report.can);
 * the API enforces the same rules, so hiding a button is a convenience, not the security check.
 */
export default function IssueCard({ report, busy, onConfirm, onDelete, signedIn }) {
  const resolved = report.status === 'resolved';
  const people = report.confirms + 1;
  const { can } = report;

  return (
    <li className={`issue${resolved ? ' is-resolved' : ''}`}>
      <article className="issue-card" aria-labelledby={`t-${report.id}`}>
        <header className="issue-head">
          <h3 className="issue-title" id={`t-${report.id}`}>
            <Link to={`/reports/${report.id}`}>{report.spot} · {buildingName(report.building)}</Link>
          </h3>
          {resolved ? <Badge status="resolved" /> : <Badge level={report.level} score={report.severity} />}
        </header>
        <p className="issue-sub">
          {ISSUE_TYPES[report.type].label} · {floorLabel(report.floor)} · {plural(people, 'report')}
        </p>
        {report.status === 'in-progress' && (
          <p className="issue-progress">
            <Badge status="in-progress" /> {report.assignedTo ? `Assigned to ${report.assignedTo.name}` : 'IT is on it'}
          </p>
        )}
        <dl className="issue-meta">
          <div><dt>Signal</dt><dd><SignalBars count={report.bars} /></dd></div>
          <div><dt>Speed</dt><dd>{report.speed} Mbps</dd></div>
          <div>
            <dt>Seen</dt>
            <dd><time dateTime={report.observedAt} title={new Date(report.observedAt).toLocaleString()}>{timeAgo(report.observedAt)}</time></dd>
          </div>
          <div><dt>Device</dt><dd>{DEVICES[report.device] || 'Other'}</dd></div>
        </dl>
        <p className={`issue-note${report.note ? '' : ' is-empty'}`}>{report.note || 'No extra details.'}</p>
        <footer className="issue-actions">
          {can.confirm && (
            <button type="button" className="btn btn-small btn-primary" disabled={busy} onClick={() => onConfirm(report)}
              aria-label={`I have this problem too at ${report.spot}`}>
              Me too
            </button>
          )}
          {report.confirmedByMe && <span className="hint">You confirmed this</span>}
          {!signedIn && !resolved && <Link className="btn btn-small btn-ghost" to="/login">Sign in to confirm</Link>}
          <Link className="btn btn-small btn-ghost" to={`/reports/${report.id}`} aria-label={`Details for ${report.spot}`}>
            {can.triage ? 'Triage' : 'Details'}
          </Link>
          {can.edit && <Link className="btn btn-small btn-ghost" to={`/report/${report.id}/edit`}>Edit</Link>}
          {can.delete && (
            <button type="button" className="btn btn-small btn-danger" disabled={busy} onClick={() => onDelete(report)}>
              Delete
            </button>
          )}
        </footer>
      </article>
    </li>
  );
}
