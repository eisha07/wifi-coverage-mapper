// Run with: npm test   (uses an in-memory MongoDB; no setup needed)
import { test, before, after, beforeEach, describe } from 'node:test';
import assert from 'node:assert/strict';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-definitely-longer-than-32-chars';
process.env.BCRYPT_ROUNDS = '4';

const { default: request } = await import('supertest');
const { default: jwt } = await import('jsonwebtoken');
const { createApp } = await import('../src/app.js');
const { connectDb, disconnectDb } = await import('../src/db.js');
const { seed, DEMO_PASSWORD } = await import('../src/seed.js');
const { Report } = await import('../src/models/Report.js');
const { User } = await import('../src/models/User.js');

const app = createApp();
const api = () => request(app);
const minutesAgo = (m) => new Date(Date.now() - m * 60_000).toISOString();

const valid = (o = {}) => ({
  building: 'library', floor: 2, spot: 'Reading room', type: 'slow', bars: 2, speed: 3.5,
  observedAt: minutesAgo(10), device: 'laptop', note: 'Test note', ...o,
});

async function login(email) {
  const res = await api().post('/api/auth/login').send({ email, password: DEMO_PASSWORD });
  assert.equal(res.status, 200, res.text);
  return { token: res.body.token, user: res.body.user, auth: { Authorization: `Bearer ${res.body.token}` } };
}

let it, ayesha, hamza;

before(async () => { await connectDb(''); });
after(async () => { await disconnectDb(); });
beforeEach(async () => {
  await seed({ reset: true });
  [it, ayesha, hamza] = await Promise.all([
    login('it.kamran@seecs.edu.pk'), login('ayesha.k@seecs.edu.pk'), login('hamza.r@seecs.edu.pk'),
  ]);
});

async function createAs(who, body = valid()) {
  const res = await api().post('/api/reports').set(who.auth).send(body);
  assert.equal(res.status, 201, res.text);
  return res.body.report;
}

describe('authentication', () => {
  test('register hashes the password and always creates a reporter', async () => {
    const res = await api().post('/api/auth/register')
      .send({ name: 'New Student', email: 'New.Student@seecs.edu.pk', password: 'abc12345', role: 'it' });
    assert.equal(res.status, 201);
    assert.equal(res.body.user.role, 'reporter', 'role in the body must be ignored');
    assert.equal(res.body.user.email, 'new.student@seecs.edu.pk');
    assert.ok(!('passwordHash' in res.body.user));
    const stored = await User.findOne({ email: 'new.student@seecs.edu.pk' }).select('+passwordHash').lean();
    assert.match(stored.passwordHash, /^\$2[aby]\$/);
    assert.notEqual(stored.passwordHash, 'abc12345');
  });

  test('register rejects non-NUST email and weak password (422)', async () => {
    const res = await api().post('/api/auth/register').send({ name: 'X', email: 'me@gmail.com', password: 'short' });
    assert.equal(res.status, 422);
    assert.ok(res.body.fields.email && res.body.fields.password && res.body.fields.name);
  });

  test('duplicate registration returns 409', async () => {
    const res = await api().post('/api/auth/register').send({ name: 'Ayesha', email: 'ayesha.k@seecs.edu.pk', password: 'abc12345' });
    assert.equal(res.status, 409);
  });

  test('wrong password and unknown email give the same 401', async () => {
    const a = await api().post('/api/auth/login').send({ email: 'ayesha.k@seecs.edu.pk', password: 'wrong-pass1' });
    const b = await api().post('/api/auth/login').send({ email: 'nobody@seecs.edu.pk', password: 'wrong-pass1' });
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.body.error, b.body.error);
  });

  test('/me needs a valid token; tampered and expired tokens are 401', async () => {
    assert.equal((await api().get('/api/auth/me')).status, 401);
    assert.equal((await api().get('/api/auth/me').set(ayesha.auth)).body.user.role, 'reporter');
    const forged = jwt.sign({ sub: ayesha.user.id, role: 'it' }, 'some-other-secret');
    assert.equal((await api().get('/api/auth/me').set('Authorization', `Bearer ${forged}`)).status, 401);
    const expired = jwt.sign({ sub: ayesha.user.id }, process.env.JWT_SECRET, { expiresIn: -10 });
    assert.equal((await api().get('/api/auth/me').set('Authorization', `Bearer ${expired}`)).status, 401);
  });
});

describe('reading reports (public)', () => {
  test('lists active reports sorted by severity without leaking reporter emails', async () => {
    const res = await api().get('/api/reports');
    assert.equal(res.status, 200);
    assert.equal(res.body.total, 8);
    const scores = res.body.reports.map((r) => r.severity);
    assert.deepEqual(scores, [...scores].sort((a, b) => b - a));
    assert.ok(res.body.reports.every((r) => !r.reporter && r.can.confirm === false && r.can.edit === false));
  });

  test('filters by building, type, status and multi-word search', async () => {
    const lib = await api().get('/api/reports?building=library&status=all');
    assert.ok(lib.body.reports.every((r) => r.building === 'library'));
    const resolved = await api().get('/api/reports?status=resolved');
    assert.equal(resolved.body.total, 2);
    const search = await api().get('/api/reports?q=central%20quiet');
    assert.equal(search.body.total, 1);
    assert.equal(search.body.reports[0].spot, 'Quiet study hall');
    const portal = await api().get('/api/reports?q=portal&status=all');
    assert.equal(portal.body.total, 2);
    const none = await api().get('/api/reports?q=zzzz');
    assert.equal(none.body.total, 0);
  });

  test('regex characters in search are treated as text, not patterns', async () => {
    const res = await api().get('/api/reports?q=.*');
    assert.equal(res.status, 200);
    assert.equal(res.body.total, 0);
  });

  test('invalid query parameters return 400', async () => {
    assert.equal((await api().get('/api/reports?building=mars')).status, 400);
    assert.equal((await api().get('/api/reports?sort=random')).status, 400);
    assert.equal((await api().get('/api/reports?limit=1000')).status, 400);
  });

  test('summary aggregates per building and type', async () => {
    const res = await api().get('/api/reports/summary');
    assert.equal(res.status, 200);
    assert.equal(res.body.totals.active, 8);
    assert.equal(res.body.totals.resolved, 2);
    assert.equal(res.body.totals['in-progress'], 1);
    assert.equal(res.body.buildings.length, 9);
    assert.equal(res.body.buildings.find((b) => b.building === 'seecs').active, 2);
    assert.equal(res.body.buildings.find((b) => b.building === 'gate').level, null);
    assert.equal(res.body.worstArea, 'seecs');
    assert.equal(res.body.totals.avgHoursToResolve, 20);
  });

  test('bad and unknown ids give 400 and 404', async () => {
    assert.equal((await api().get('/api/reports/not-an-id')).status, 400);
    assert.equal((await api().get('/api/reports/64b7f0000000000000000000')).status, 404);
  });
});

describe('creating and editing (signed in)', () => {
  test('anonymous create is 401', async () => {
    const res = await api().post('/api/reports').send(valid());
    assert.equal(res.status, 401);
    assert.equal(await Report.countDocuments(), 10);
  });

  test('signed-in user creates a report; server computes severity and owner', async () => {
    const r = await createAs(ayesha, valid({ severity: 0, owner: hamza.user.id, status: 'resolved' }));
    assert.equal(r.severity, 25 + 20 + 12, 'client-sent severity is ignored');
    assert.equal(r.status, 'open', 'client-sent status is ignored');
    assert.equal(r.mine, true);
    assert.equal(r.reporter.email, 'ayesha.k@seecs.edu.pk');
    assert.equal(r.history[0].kind, 'created');
  });

  test('server validation repeats every Assignment 1 rule (422)', async () => {
    const cases = [
      [{ spot: '   ' }, 'spot'],
      [{ floor: 9 }, 'floor'],
      [{ bars: 2.5 }, 'bars'],
      [{ speed: '5' }, 'speed'],
      [{ type: 'no-signal', speed: 4 }, 'speed'],
      [{ observedAt: new Date(Date.now() + 3_600_000).toISOString() }, 'observedAt'],
      [{ observedAt: new Date(Date.now() - 40 * 86_400_000).toISOString() }, 'observedAt'],
      [{ building: 'mars' }, 'building'],
      [{ note: 'x'.repeat(281) }, 'note'],
    ];
    for (const [patch, field] of cases) {
      const res = await api().post('/api/reports').set(ayesha.auth).send(valid(patch));
      assert.equal(res.status, 422, `${JSON.stringify(patch)} should be rejected`);
      assert.ok(res.body.fields[field], `expected an error on ${field}`);
    }
  });

  test('NoSQL-injection style objects are rejected, not executed', async () => {
    const res = await api().post('/api/reports').set(ayesha.auth).send(valid({ building: { $ne: null } }));
    assert.equal(res.status, 422);
    const login = await api().post('/api/auth/login').send({ email: { $gt: '' }, password: { $gt: '' } });
    assert.equal(login.status, 422);
  });

  test('HTML in text is stored as text and escaped in JSON', async () => {
    await createAs(ayesha, valid({ spot: '<b>Hall</b>', note: '<script>alert(1)</script>' }));
    const res = await api().get('/api/reports?q=alert');
    assert.ok(!res.text.includes('<script>'));
    assert.equal(res.body.reports[0].note, '<script>alert(1)</script>');
  });

  test('duplicate spot (normalised) within 48 h is 409 with the existing id', async () => {
    const res = await api().post('/api/reports').set(hamza.auth).send(valid({ building: 'seecs', floor: 2, spot: 'lab-3' }));
    assert.equal(res.status, 409);
    assert.ok(res.body.duplicateId);
    const check = await api().get('/api/reports/duplicate-check?building=seecs&floor=2&spot=LAB%20%203');
    assert.equal(check.body.duplicate.id, res.body.duplicateId);
  });

  test('owner can edit; another reporter gets 403; IT cannot edit someone else\'s facts', async () => {
    const r = await createAs(ayesha);
    const ok = await api().put(`/api/reports/${r.id}`).set(ayesha.auth).send(valid({ spot: 'Reading room B', speed: 0.5 }));
    assert.equal(ok.status, 200);
    assert.equal(ok.body.report.spot, 'Reading room B');
    assert.equal(ok.body.report.severity, 25 + 20 + 20);
    assert.equal((await api().put(`/api/reports/${r.id}`).set(hamza.auth).send(valid())).status, 403);
    assert.equal((await api().put(`/api/reports/${r.id}`).set(it.auth).send(valid())).status, 403);
    assert.equal((await api().put(`/api/reports/${r.id}`).send(valid())).status, 401);
  });

  test('delete: other reporter 403, owner 204, twice 404; IT may delete any report', async () => {
    const r = await createAs(ayesha);
    assert.equal((await api().delete(`/api/reports/${r.id}`).set(hamza.auth)).status, 403);
    assert.equal((await api().delete(`/api/reports/${r.id}`).set(ayesha.auth)).status, 204);
    assert.equal((await api().delete(`/api/reports/${r.id}`).set(ayesha.auth)).status, 404);
    const theirs = await Report.findOne({ spot: 'Main foyer' });
    assert.equal((await api().delete(`/api/reports/${theirs.id}`).set(it.auth)).status, 204);
  });
});

describe('confirmations', () => {
  test('"Me too" counts once per account, raises severity, and not on your own report', async () => {
    const r = await createAs(ayesha);
    assert.equal((await api().post(`/api/reports/${r.id}/confirm`)).status, 401);
    assert.equal((await api().post(`/api/reports/${r.id}/confirm`).set(ayesha.auth)).status, 409);
    const first = await api().post(`/api/reports/${r.id}/confirm`).set(hamza.auth);
    assert.equal(first.status, 200);
    assert.equal(first.body.report.confirms, 1);
    assert.equal(first.body.report.severity, r.severity + 5);
    assert.equal(first.body.report.can.confirm, false);
    const [a, b] = await Promise.all([
      api().post(`/api/reports/${r.id}/confirm`).set(hamza.auth),
      api().post(`/api/reports/${r.id}/confirm`).set(hamza.auth),
    ]);
    assert.deepEqual([a.status, b.status], [409, 409]);
    assert.equal((await Report.findById(r.id)).confirms, 1);
  });
});

describe('IT triage workflow (role checks)', () => {
  test('reporters cannot change status or assign (403); anonymous gets 401', async () => {
    const r = await createAs(ayesha);
    assert.equal((await api().patch(`/api/reports/${r.id}/status`).set(ayesha.auth).send({ status: 'resolved', note: 'fixed it' })).status, 403);
    assert.equal((await api().patch(`/api/reports/${r.id}/assign`).set(hamza.auth).send({ assigneeId: it.user.id })).status, 403);
    assert.equal((await api().patch(`/api/reports/${r.id}/status`).send({ status: 'resolved' })).status, 401);
    assert.equal((await api().get('/api/users/it').set(ayesha.auth)).status, 403);
  });

  test('IT assigns (moves to in-progress), then resolves with a required note', async () => {
    const r = await createAs(ayesha);
    const assigned = await api().patch(`/api/reports/${r.id}/assign`).set(it.auth).send({ assigneeId: it.user.id });
    assert.equal(assigned.status, 200);
    assert.equal(assigned.body.report.status, 'in-progress');
    assert.equal(assigned.body.report.assignedTo.id, it.user.id);

    const noNote = await api().patch(`/api/reports/${r.id}/status`).set(it.auth).send({ status: 'resolved' });
    assert.equal(noNote.status, 422);
    const done = await api().patch(`/api/reports/${r.id}/status`).set(it.auth).send({ status: 'resolved', note: 'Replaced the access point.' });
    assert.equal(done.status, 200);
    assert.ok(done.body.report.resolvedAt);
    assert.deepEqual(done.body.report.history.map((e) => e.kind), ['created', 'assigned', 'status', 'status']);

    assert.equal((await api().patch(`/api/reports/${r.id}/status`).set(it.auth).send({ status: 'resolved', note: 'again please' })).status, 409);
    assert.equal((await api().put(`/api/reports/${r.id}`).set(ayesha.auth).send(valid())).status, 409, 'resolved is locked for edits');
    assert.equal((await api().post(`/api/reports/${r.id}/confirm`).set(hamza.auth)).status, 409);
  });

  test('cannot assign to a non-IT account; invalid status is 422', async () => {
    const r = await createAs(ayesha);
    assert.equal((await api().patch(`/api/reports/${r.id}/assign`).set(it.auth).send({ assigneeId: hamza.user.id })).status, 422);
    assert.equal((await api().patch(`/api/reports/${r.id}/status`).set(it.auth).send({ status: 'done' })).status, 422);
  });

  test('comments: owner and IT may post, other reporters 403; names hidden from the public', async () => {
    const r = await createAs(ayesha);
    assert.equal((await api().post(`/api/reports/${r.id}/comments`).set(hamza.auth).send({ text: 'hello there' })).status, 403);
    assert.equal((await api().post(`/api/reports/${r.id}/comments`).set(ayesha.auth).send({ text: ' ' })).status, 422);
    assert.equal((await api().post(`/api/reports/${r.id}/comments`).set(ayesha.auth).send({ text: 'Still dropping today.' })).status, 201);
    const reply = await api().post(`/api/reports/${r.id}/comments`).set(it.auth).send({ text: 'Technician visiting at 3 pm.' });
    assert.equal(reply.status, 201);
    assert.equal(reply.body.report.history.at(-1).by.name, 'Kamran (IT Support)');
    const pub = await api().get(`/api/reports/${r.id}`);
    assert.equal(pub.body.report.history.at(-1).by.role, 'it');
    assert.equal(pub.body.report.history.at(-1).by.name, undefined);
  });
});

describe('robustness', () => {
  test('malformed JSON is 400; unknown endpoint is 404; health check works', async () => {
    const bad = await api().post('/api/reports').set(ayesha.auth).set('Content-Type', 'application/json').send('{"oops');
    assert.equal(bad.status, 400);
    assert.equal((await api().get('/api/nope')).status, 404);
    assert.equal((await api().get('/api/health')).body.db, 'connected');
  });
});
