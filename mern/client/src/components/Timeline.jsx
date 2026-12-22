import { STATUS_LABELS } from '../lib/constants.js';
import { timeAgo } from '../lib/format.js';

function who(by) {
  if (!by) return 'System';
  if (by.name) return by.name;
  return by.role === 'it' ? 'IT support' : 'Reporter';
}

function describe(e) {
  switch (e.kind) {
    case 'created': return 'reported the issue';
    case 'edited': return 'edited the report';
    case 'confirmed': return 'confirmed it ("Me too")';
    case 'assigned': return e.to ? `assigned it to ${e.to}` : 'removed the assignment';
    case 'status': return `changed status: ${STATUS_LABELS[e.from] ?? e.from} → ${STATUS_LABELS[e.to] ?? e.to}`;
    case 'comment': return 'posted an update';
    default: return e.kind;
  }
}

/** Report history, newest first (new in Assignment 3). */
export default function Timeline({ events = [] }) {
  if (!events.length) return <p className="hint">No activity yet.</p>;
  return (
    <ol className="timeline">
      {[...events].reverse().map((e) => (
        <li key={e.id} className="timeline-item" data-kind={e.kind} data-role={e.by?.role}>
          <p className="timeline-line">
            <strong>{who(e.by)}</strong> {describe(e)}{' '}
            <time className="hint" dateTime={e.at} title={new Date(e.at).toLocaleString()}>· {timeAgo(e.at)}</time>
          </p>
          {e.text && <p className="timeline-text">{e.text}</p>}
        </li>
      ))}
    </ol>
  );
}
