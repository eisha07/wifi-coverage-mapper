// Demo data: the same 10 sample reports as Assignments 1 and 2, now owned by real (demo) accounts.
import { User } from './models/User.js';
import { Report } from './models/Report.js';

// Demo-only accounts for local testing and the class demo. Never reuse these passwords anywhere real.
export const DEMO_PASSWORD = 'Demo1234';
const USERS = [
  { key: 'it1', name: 'Kamran (IT Support)', email: 'it.kamran@seecs.edu.pk', role: 'it' },
  { key: 'it2', name: 'Nadia (IT Support)', email: 'it.nadia@nust.edu.pk', role: 'it' },
  { key: 'ayesha', name: 'Ayesha Khan', email: 'ayesha.k@seecs.edu.pk', role: 'reporter' },
  { key: 'hamza', name: 'Hamza Raza', email: 'hamza.r@seecs.edu.pk', role: 'reporter' },
  { key: 'sana', name: 'Sana Malik', email: 'sana.m@nust.edu.pk', role: 'reporter' },
  { key: 'bilal', name: 'Bilal Ahmed', email: 'bilal.a@seecs.edu.pk', role: 'reporter' },
];

// [owner, building, floor, spot, type, bars, speed, hoursAgo, device, note, status, confirms, assignee]
const REPORTS = [
  ['ayesha', 'seecs', 2, 'Lab 3', 'drops', 1, 2.4, 3, 'laptop', 'Drops every 5–10 minutes during lab sessions when the room is full.', 'in-progress', 4, 'it1'],
  ['hamza', 'seecs', 0, 'Main foyer', 'slow', 3, 4.1, 20, 'phone', 'Full-ish bars but pages crawl around lunch time.', 'open', 1],
  ['sana', 'library', 1, 'Quiet study hall', 'no-signal', 0, 0, 6, 'laptop', 'Back corner near the windows has no network at all.', 'open', 6],
  ['bilal', 'hostels', 3, 'Room 312 corridor', 'drops', 1, 1.2, 30, 'phone', 'Disconnects every night after 11 pm, reconnects in the morning.', 'open', 3],
  ['ayesha', 'cafe', 0, 'Outdoor seating', 'slow', 2, 3.5, 50, 'phone', 'Video calls freeze. Indoor tables are fine.', 'open', 0],
  ['hamza', 'nbs', 1, 'Seminar hall', 'login', 4, 0.5, 12, 'laptop', "Captive portal page never loads, so I can't sign in.", 'open', 2],
  ['sana', 'smme', 2, 'Workshop B', 'no-signal', 0, 0, 72, 'tablet', 'Access point was unplugged. IT fixed it the next day.', 'resolved', 1, 'it2'],
  ['bilal', 'sports', 0, 'Gym entrance', 'slow', 1, 6.8, 9, 'phone', '', 'open', 0],
  ['hamza', 'seecs', 3, 'Faculty block', 'login', 3, 12, 100, 'laptop', 'Portal rejected valid passwords for a day. Resolved after reset.', 'resolved', 2, 'it1'],
  ['sana', 'sada', 1, 'Studio 2', 'drops', 2, 8.5, 15, 'tablet', 'Uploads of large design files fail halfway.', 'open', 1],
];

export async function seed({ reset = false } = {}) {
  if (reset) {
    await Promise.all([Report.deleteMany({}), User.deleteMany({})]);
  } else if (await User.estimatedDocumentCount()) {
    return { seeded: false };
  }
  const passwordHash = await User.hashPassword(DEMO_PASSWORD);
  const created = await User.insertMany(USERS.map(({ key, ...u }) => ({ ...u, passwordHash })));
  const ids = Object.fromEntries(USERS.map((u, i) => [u.key, created[i]._id]));

  const now = Date.now();
  for (const [owner, building, floor, spot, type, bars, speed, hoursAgo, device, note, status, confirms, assignee] of REPORTS) {
    const observedAt = new Date(now - hoursAgo * 3_600_000);
    const history = [{ kind: 'created', by: ids[owner], at: observedAt }];
    if (assignee) history.push({ kind: 'assigned', by: ids[assignee], to: USERS.find((u) => u.key === assignee).name, at: new Date(observedAt.getTime() + 3_600_000) });
    if (status !== 'open') history.push({ kind: 'status', by: ids[assignee], from: 'open', to: 'in-progress', at: new Date(observedAt.getTime() + 3_600_000) });
    const resolvedAt = status === 'resolved' ? new Date(observedAt.getTime() + 20 * 3_600_000) : null;
    if (resolvedAt) history.push({ kind: 'status', by: ids[assignee], from: 'in-progress', to: 'resolved', text: 'Fixed on site. See note.', at: resolvedAt });
    // Seeded "confirms" are counts carried over from the sample data; they have no confirmedBy accounts.
    await Report.create({
      owner: ids[owner], building, floor, spot, type, bars, speed, observedAt, device, note, status, confirms,
      assignedTo: assignee ? ids[assignee] : null, resolvedAt, history,
    });
  }
  return { seeded: true, users: created.length, reports: REPORTS.length };
}
