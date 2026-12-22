import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router';
import { api, describeError } from '../lib/api.js';
import { useApi } from '../lib/useApi.js';
import { DEVICES, ISSUE_TYPES, STATUS_LABELS } from '../lib/constants.js';
import { buildingName, floorLabel, plural, timeAgo } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { AsyncState, Badge, Message, SignalBars } from '../components/ui.jsx';
import Timeline from '../components/Timeline.jsx';
import TriagePanel from '../components/TriagePanel.jsx';

export default function ReportDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { data, error, loading, reload, setData } = useApi((signal) => api(`/reports/${id}`, { signal }), [id, user?.id]);
  const [msg, setMsg] = useState({ text: location.state?.flash || '', tone: location.state?.flash ? 'success' : 'info' });
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);

  const report = data?.report;
  const replace = (r) => setData({ report: r });

  async function run(fn, ok) {
    setBusy(true);
    setMsg({ text: 'Saving…', tone: 'info' });
    try {
      const res = await fn();
      if (res?.report) replace(res.report);
      setMsg({ text: ok, tone: 'success' });
      return true;
    } catch (err) {
      setMsg({ text: describeError(err), tone: 'error' });
      if (err.status === 404) reload();
      return false;
    } finally {
      setBusy(false);
    }
  }

  const confirm = () => run(() => api(`/reports/${id}/confirm`, { method: 'POST' }), 'Added your confirmation.');
  const remove = async () => {
    if (!window.confirm(`Delete the report for “${report.spot}”? This cannot be undone.`)) return;
    if (await run(() => api(`/reports/${id}`, { method: 'DELETE' }), 'Report deleted.')) navigate('/', { replace: true });
  };
  const postComment = async (e) => {
    e.preventDefault();
    if (await run(() => api(`/reports/${id}/comments`, { method: 'POST', body: { text: comment } }), 'Update posted.')) setComment('');
  };

  return (
    <section className="section" aria-labelledby="detail-title">
      <div className="container">
        <p><Link to="/">← Back to all issues</Link></p>
        <AsyncState loading={loading && !report} error={error} onRetry={reload}>
          {report && (
            <div className="detail-layout">
              <article className={`card detail-card${report.status === 'resolved' ? ' is-resolved' : ''}`}>
                <header className="issue-head">
                  <div>
                    <p className="eyebrow">{buildingName(report.building)} · {floorLabel(report.floor)}</p>
                    <h1 id="detail-title" className="page-title">{report.spot}</h1>
                  </div>
                  <div className="badge-stack">
                    <Badge level={report.level} score={report.severity} />
                    <Badge status={report.status} />
                  </div>
                </header>
                <p className="issue-sub">
                  {ISSUE_TYPES[report.type].label} · {plural(report.confirms + 1, 'person', 'people')} affected ·{' '}
                  {STATUS_LABELS[report.status]}{report.assignedTo ? ` · assigned to ${report.assignedTo.name}` : ''}
                </p>
                <dl className="issue-meta">
                  <div><dt>Signal</dt><dd><SignalBars count={report.bars} /></dd></div>
                  <div><dt>Speed</dt><dd>{report.speed} Mbps</dd></div>
                  <div><dt>Seen</dt><dd><time dateTime={report.observedAt} title={new Date(report.observedAt).toLocaleString()}>{timeAgo(report.observedAt)}</time></dd></div>
                  <div><dt>Device</dt><dd>{DEVICES[report.device]}</dd></div>
                  {report.reporter && <div className="meta-wide"><dt>Reporter</dt><dd>{report.reporter.name} ({report.reporter.email})</dd></div>}
                </dl>
                <p className={`issue-note${report.note ? '' : ' is-empty'}`}>{report.note || 'No extra details.'}</p>

                <footer className="issue-actions">
                  {report.can.confirm && <button type="button" className="btn btn-small btn-primary" disabled={busy} onClick={confirm}>Me too</button>}
                  {report.confirmedByMe && <span className="hint">You confirmed this report.</span>}
                  {!user && report.status !== 'resolved' && (
                    <Link className="btn btn-small btn-ghost" to="/login" state={{ from: location.pathname }}>Sign in to confirm</Link>
                  )}
                  {report.can.edit && <Link className="btn btn-small btn-ghost" to={`/report/${report.id}/edit`}>Edit</Link>}
                  {report.can.delete && <button type="button" className="btn btn-small btn-danger" disabled={busy} onClick={remove}>Delete</button>}
                </footer>
                <Message tone={msg.tone}>{msg.text}</Message>
              </article>

              <div className="detail-side">
                {report.can.triage && <TriagePanel key={report.status} report={report} onChanged={replace} />}

                <section className="card" aria-labelledby="timeline-title">
                  <h2 id="timeline-title" className="h3">Activity</h2>
                  {report.can.comment && (
                    <form className="comment-form" onSubmit={postComment}>
                      <label htmlFor="comment">Post an update</label>
                      <textarea id="comment" rows={2} maxLength={500} value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder={report.can.triage ? 'e.g. Technician visiting at 3 pm' : 'e.g. Still happening today'} />
                      <button type="submit" className="btn btn-small btn-primary" disabled={busy || comment.trim().length < 2}>Post update</button>
                    </form>
                  )}
                  <Timeline events={report.history} />
                </section>
              </div>
            </div>
          )}
        </AsyncState>
      </div>
    </section>
  );
}
