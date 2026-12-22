import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { api, describeError } from '../lib/api.js';
import { useApi, useDebounced } from '../lib/useApi.js';
import { BUILDINGS, DEVICES, ISSUE_TYPES, MAX_REPORT_AGE_DAYS } from '../lib/constants.js';
import { buildingName, calculateSeverity, floorLabel, levelFor, plural, timeAgo, toLocalInputValue } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { AsyncState, Field, Message } from '../components/ui.jsx';

const HOUR = 3_600_000;
const blank = () => ({
  building: '', floor: '0', spot: '', type: '', bars: '2', speed: '', observed: toLocalInputValue(new Date()), device: '', note: '',
});

/** Client-side checks give instant feedback. The server repeats every one of them (and is the one that counts). */
function checkForm(f, editing) {
  const e = {};
  if (!f.building) e.building = 'Choose a building.';
  const floor = Number(f.floor);
  if (f.floor === '' || !Number.isInteger(floor) || floor < -1 || floor > 6) e.floor = 'Floor must be a whole number from -1 to 6.';
  const spot = f.spot.trim();
  if (spot.length < 2) e.spot = 'Enter at least 2 visible characters, for example “Lab 3”.';
  if (!f.type) e.type = 'Choose an issue type.';
  const speed = Number(f.speed);
  if (f.speed === '' || !Number.isFinite(speed) || speed < 0 || speed > 1000) e.speed = 'Speed must be a number from 0 to 1000 Mbps.';
  else if (f.type === 'no-signal' && speed > 0) e.speed = '“No signal” means 0 Mbps. Choose a different issue type if some data loaded.';
  const t = Date.parse(f.observed);
  if (Number.isNaN(t)) e.observed = 'Enter a valid date and time.';
  else if (t > Date.now() + 5 * 60_000) e.observed = "The time can't be in the future.";
  else if (!editing && t < Date.now() - MAX_REPORT_AGE_DAYS * 24 * HOUR) e.observed = `Only report problems from the last ${MAX_REPORT_AGE_DAYS} days.`;
  if (!f.device) e.device = 'Choose a device.';
  if (f.note.length > 280) e.note = 'Note must be 280 characters or fewer.';
  return e;
}

const toBody = (f) => ({
  building: f.building,
  floor: Number(f.floor),
  spot: f.spot.trim().replace(/\s+/g, ' '),
  type: f.type,
  bars: Number(f.bars),
  speed: Math.round(Number(f.speed) * 10) / 10,
  observedAt: new Date(f.observed).toISOString(),
  device: f.device,
  note: f.note.trim(),
});

// Server field names → form field names
const SERVER_FIELD = { observedAt: 'observed' };

export default function ReportFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const { user } = useAuth();
  const [form, setForm] = useState(blank);
  const [touched, setTouched] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  const [message, setMessage] = useState({ text: '', tone: 'info' });
  const [saving, setSaving] = useState(false);
  const spotRef = useRef(null);

  const existing = useApi((signal) => (editing ? api(`/reports/${id}`, { signal }) : Promise.resolve(null)), [id]);
  useEffect(() => {
    const r = existing.data?.report;
    if (!r) return;
    setForm({
      building: r.building, floor: String(r.floor), spot: r.spot, type: r.type, bars: String(r.bars), speed: String(r.speed),
      observed: toLocalInputValue(new Date(r.observedAt)), device: r.device, note: r.note,
    });
  }, [existing.data]);

  const errors = useMemo(() => ({ ...checkForm(form, editing), ...serverErrors }), [form, editing, serverErrors]);
  const showError = (name) => (touched[name] || touched.__all ? errors[name] : undefined);

  // Live duplicate check against the server (same rule as Assignments 1–2).
  const dupKey = useDebounced(`${form.building}|${form.floor}|${form.spot}`, 350);
  const [duplicate, setDuplicate] = useState(null);
  useEffect(() => {
    const [building, floor, spot] = dupKey.split('|');
    if (!building || spot.trim().length < 2 || floor === '') { setDuplicate(null); return undefined; }
    const controller = new AbortController();
    api('/reports/duplicate-check', { signal: controller.signal, query: { building, floor, spot, ignore: id } })
      .then((d) => setDuplicate(d.duplicate))
      .catch(() => {});
    return () => controller.abort();
  }, [dupKey, id]);

  const update = (name) => (e) => {
    setForm((f) => ({ ...f, [name]: e.target.value }));
    setServerErrors(({ [name]: _drop, ...rest }) => rest);
    // A warning for the old location must not block the new one while the debounced re-check runs.
    if (['building', 'floor', 'spot'].includes(name)) setDuplicate(null);
    if (message.tone !== 'success' || name !== 'note') setMessage({ text: '', tone: 'info' });
  };
  const touch = (name) => () => setTouched((t) => ({ ...t, [name]: true }));

  const preview = useMemo(() => {
    const speed = Number(form.speed);
    if (!form.type || form.speed === '' || !Number.isFinite(speed) || speed < 0) return null;
    const score = calculateSeverity({ type: form.type, bars: Number(form.bars), speed });
    return { score, level: levelFor(score) };
  }, [form.type, form.bars, form.speed]);

  async function handleSubmit(e) {
    e.preventDefault();
    setTouched({ __all: true });
    if (Object.keys(checkForm(form, editing)).length) {
      setMessage({ text: 'Please fix the highlighted fields.', tone: 'error' });
      return;
    }
    if (duplicate) {
      setMessage({ text: 'This spot already has an open report. Add your confirmation or change the location.', tone: 'error' });
      return;
    }
    setSaving(true);
    setMessage({ text: 'Saving…', tone: 'info' });
    try {
      const body = toBody(form);
      const res = editing
        ? await api(`/reports/${id}`, { method: 'PUT', body })
        : await api('/reports', { method: 'POST', body });
      navigate(`/reports/${res.report.id}`, {
        state: { flash: editing ? 'Changes saved.' : `Thanks! Report added with ${res.report.level} severity.` },
      });
    } catch (err) {
      const mapped = Object.fromEntries(Object.entries(err.fields).map(([k, v]) => [SERVER_FIELD[k] || k, v]));
      setServerErrors(mapped);
      setMessage({ text: describeError(err), tone: 'error' });
      if (err.status === 409 && err.data.duplicateId) {
        api(`/reports/${err.data.duplicateId}`).then((d) => setDuplicate(d.report)).catch(() => {});
      }
      setSaving(false);
    }
  }

  async function confirmDuplicate() {
    try {
      await api(`/reports/${duplicate.id}/confirm`, { method: 'POST' });
      navigate(`/reports/${duplicate.id}`, { state: { flash: `Added your confirmation to “${duplicate.spot}”.` } });
    } catch (err) {
      setMessage({ text: describeError(err), tone: 'error' });
    }
  }

  const now = new Date();
  const people = duplicate ? duplicate.confirms + 1 : 0;

  return (
    <section className="section section-alt" aria-labelledby="report-title">
      <div className="container">
        <header className="section-head">
          <h1 id="report-title" className="page-title">{editing ? 'Edit your report' : 'Report a WiFi problem'}</h1>
          <p>All fields are required unless marked optional. You are signed in as <strong>{user.email}</strong>, which is saved as the reporter.</p>
        </header>

        <AsyncState loading={existing.loading} error={existing.error} onRetry={existing.reload}>
          {editing && existing.data && !existing.data.report.can.edit ? (
            <AsyncState empty emptyTitle="You can't edit this report"
              emptyText="Only the person who filed a report can edit it, and only until it is resolved."
              emptyAction={<Link className="btn btn-primary btn-small" to={`/reports/${id}`}>Back to the report</Link>} />
          ) : (
            <div className="report-layout">
              <form className="card report-form" noValidate onSubmit={handleSubmit}>
                <fieldset>
                  <legend>Location</legend>
                  <div className="field-grid">
                    <Field id="building" label="Building" error={showError('building')}>
                      {(a) => (
                        <select {...a} value={form.building} onChange={update('building')} onBlur={touch('building')} required>
                          <option value="">Choose a building</option>
                          {BUILDINGS.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select>
                      )}
                    </Field>
                    <Field id="floor" label="Floor" hint="0 is ground floor, −1 is basement." error={showError('floor')}>
                      {(a) => (
                        <input {...a} type="number" inputMode="numeric" min={-1} max={6} step={1} required
                          value={form.floor} onChange={update('floor')} onBlur={touch('floor')} />
                      )}
                    </Field>
                    <Field id="spot" label="Room or spot" wide error={showError('spot')}>
                      {(a) => (
                        <input {...a} ref={spotRef} type="text" minLength={2} maxLength={40} autoComplete="off" required
                          placeholder="e.g. Lab 3, near the stairs" value={form.spot} onChange={update('spot')} onBlur={touch('spot')} />
                      )}
                    </Field>
                  </div>
                  {duplicate && (
                    <div className="alert" role="status">
                      <p>
                        “{duplicate.spot}” on {floorLabel(duplicate.floor).toLowerCase()} of {buildingName(duplicate.building)} was
                        already reported {timeAgo(duplicate.observedAt)} as “{ISSUE_TYPES[duplicate.type].label}” ({plural(people, 'person', 'people')} so far).
                      </p>
                      {duplicate.can.confirm ? (
                        <button type="button" className="btn btn-small btn-primary" onClick={confirmDuplicate}>Add my confirmation instead</button>
                      ) : (
                        <Link className="btn btn-small btn-ghost" to={`/reports/${duplicate.id}`}>View that report</Link>
                      )}
                    </div>
                  )}
                </fieldset>

                <fieldset>
                  <legend>Problem</legend>
                  <fieldset className="choice-group" aria-describedby={showError('type') ? 'type-error' : undefined}>
                    <legend>Issue type</legend>
                    <div className="chips">
                      {Object.entries(ISSUE_TYPES).map(([value, t]) => (
                        <label className="chip" key={value}>
                          <input type="radio" name="type" value={value} checked={form.type === value}
                            onChange={(e) => { update('type')(e); touch('type')(); }} required /> {t.label}
                        </label>
                      ))}
                    </div>
                    {showError('type') && <small id="type-error" className="field-error">{errors.type}</small>}
                  </fieldset>
                  <div className="field-grid">
                    <div className="field">
                      <label htmlFor="bars">Signal bars shown</label>
                      <input id="bars" type="range" min={0} max={4} step={1} value={form.bars} onChange={update('bars')} aria-describedby="bars-output" />
                      <output id="bars-output" htmlFor="bars" className="hint">{form.bars} of 4 bars</output>
                    </div>
                    <Field id="speed" label="Download speed (Mbps)" hint="Use any speed test. Enter 0 if nothing loads." error={showError('speed')}>
                      {(a) => (
                        <input {...a} type="number" inputMode="decimal" min={0} max={1000} step={0.1} placeholder="e.g. 3.5" required
                          value={form.speed} onChange={update('speed')} onBlur={touch('speed')} />
                      )}
                    </Field>
                    <Field id="observed" label="When did it happen?" error={showError('observed')}>
                      {(a) => (
                        <input {...a} type="datetime-local" required value={form.observed} onChange={update('observed')} onBlur={touch('observed')}
                          max={toLocalInputValue(now)} min={editing ? undefined : toLocalInputValue(new Date(now - MAX_REPORT_AGE_DAYS * 24 * HOUR))} />
                      )}
                    </Field>
                    <Field id="device" label="Device" error={showError('device')}>
                      {(a) => (
                        <select {...a} value={form.device} onChange={update('device')} onBlur={touch('device')} required>
                          <option value="">Choose a device</option>
                          {Object.entries(DEVICES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                        </select>
                      )}
                    </Field>
                  </div>
                </fieldset>

                <fieldset>
                  <legend>Details</legend>
                  <Field id="note" label="What did you notice?" optional wide hint={`${form.note.length} / 280 characters`} error={showError('note')}>
                    {(a) => <textarea {...a} rows={3} maxLength={280} value={form.note} onChange={update('note')} onBlur={touch('note')} />}
                  </Field>
                </fieldset>

                <p className="severity-line">
                  Estimated severity:{' '}
                  <output className="badge" data-level={preview?.level.id ?? ''} htmlFor="bars speed">
                    {preview ? `${preview.level.label} · ${preview.score}` : 'Pick an issue type and speed'}
                  </output>
                </p>

                <div className="form-actions">
                  <button type="submit" className="btn btn-primary" disabled={saving}>{editing ? 'Save changes' : 'Submit report'}</button>
                  {editing ? (
                    <Link className="btn btn-ghost" to={`/reports/${id}`}>Cancel</Link>
                  ) : (
                    <button type="button" className="btn btn-ghost" onClick={() => { setForm(blank()); setTouched({}); setServerErrors({}); setMessage({ text: '' }); }}>
                      Clear form
                    </button>
                  )}
                </div>
                <Message tone={message.tone}>{message.text}</Message>
              </form>

              <aside className="card info-card" aria-labelledby="score-title">
                <h2 id="score-title" className="h3">How severity is scored</h2>
                <p>Each report gets a score from 0 to 100. The preview is calculated in your browser; the server calculates the final score.</p>
                <ul className="score-list">
                  <li><strong>Issue type</strong> No signal 50, disconnects 35, slow 25, login 20</li>
                  <li><strong>Weak signal</strong> +10 for every missing bar</li>
                  <li><strong>Low speed</strong> +20 under 1 Mbps, +12 under 5, +5 under 15</li>
                  <li><strong>Crowd</strong> +5 per confirmation, up to +20</li>
                </ul>
                <p className="hint">70+ critical · 45+ high · 25+ medium · below 25 low</p>
                <h2 className="h3">Duplicate check</h2>
                <p>If an open report for the same building, floor and spot exists from the last 48 hours, you&apos;ll be asked to confirm it instead of filing a new one.</p>
              </aside>
            </div>
          )}
        </AsyncState>
      </div>
    </section>
  );
}
