import { useState } from 'react';
import { api, describeError } from '../lib/api.js';
import { useApi } from '../lib/useApi.js';
import { STATUS_LABELS } from '../lib/constants.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Message } from './ui.jsx';

/** IT-only controls: assign a technician and move the report through open → in progress → resolved. */
export default function TriagePanel({ report, onChanged }) {
  const { user } = useAuth();
  const staff = useApi((signal) => api('/users/it', { signal }), []);
  const [status, setStatus] = useState(report.status === 'open' ? 'in-progress' : report.status === 'in-progress' ? 'resolved' : 'open');
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState({ text: '', tone: 'info' });
  const [busy, setBusy] = useState(false);

  async function run(fn, ok) {
    setBusy(true);
    setMsg({ text: 'Saving…', tone: 'info' });
    try {
      const res = await fn();
      setMsg({ text: ok, tone: 'success' });
      setNote('');
      onChanged(res.report);
    } catch (err) {
      setMsg({ text: describeError(err), tone: 'error' });
    } finally {
      setBusy(false);
    }
  }

  const assign = (assigneeId) => run(
    () => api(`/reports/${report.id}/assign`, { method: 'PATCH', body: { assigneeId } }),
    assigneeId ? 'Assigned.' : 'Assignment removed.',
  );

  const changeStatus = (e) => {
    e.preventDefault();
    run(() => api(`/reports/${report.id}/status`, { method: 'PATCH', body: { status, note: note.trim() || undefined } }),
      `Status changed to ${STATUS_LABELS[status].toLowerCase()}.`);
  };

  const resolved = report.status === 'resolved';
  const options = Object.keys(STATUS_LABELS).filter((s) => s !== report.status);

  return (
    <section className="card triage" aria-labelledby="triage-title">
      <h2 id="triage-title" className="h3">IT triage</h2>

      <div className="field">
        <label htmlFor="assignee">Assigned technician</label>
        <div className="inline-row">
          <select id="assignee" value={report.assignedTo?.id ?? ''} disabled={busy || resolved || staff.loading}
            onChange={(e) => assign(e.target.value || null)}>
            <option value="">Unassigned</option>
            {staff.data?.users.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
          </select>
          {!resolved && report.assignedTo?.id !== user.id && (
            <button type="button" className="btn btn-small btn-ghost" disabled={busy} onClick={() => assign(user.id)}>Assign to me</button>
          )}
        </div>
        {resolved && <small className="hint">Reopen the report to change the assignment.</small>}
        {staff.error && <small className="field-error">Couldn&apos;t load IT staff: {staff.error.message}</small>}
      </div>

      <form onSubmit={changeStatus} className="triage-form">
        <div className="field">
          <label htmlFor="new-status">Change status</label>
          <select id="new-status" value={status} onChange={(e) => setStatus(e.target.value)} disabled={busy}>
            {options.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="status-note">
            {status === 'resolved' ? 'Resolution note' : 'Note'} {status !== 'resolved' && <span className="optional">(optional)</span>}
          </label>
          <textarea id="status-note" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)}
            placeholder={status === 'resolved' ? 'What was fixed? (at least 5 characters)' : ''} required={status === 'resolved'} minLength={status === 'resolved' ? 5 : undefined} />
        </div>
        <button type="submit" className="btn btn-primary btn-small" disabled={busy || !options.includes(status)}>Update status</button>
      </form>
      <Message tone={msg.tone}>{msg.text}</Message>
    </section>
  );
}
