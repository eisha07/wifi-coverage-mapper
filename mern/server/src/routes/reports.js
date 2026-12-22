import { Router } from 'express';
import mongoose from 'mongoose';
import { Report } from '../models/Report.js';
import { User } from '../models/User.js';
import { ApiError, asyncHandler } from '../lib/errors.js';
import { validateReport, validateText } from '../lib/validate.js';
import {
  BUILDINGS, TYPES, STATUSES, BUILDING_NAMES, TYPE_LABELS, DUPLICATE_HOURS, normaliseSpot, severityLevel,
} from '../lib/rules.js';
import { requireAuth, requireRole } from '../middleware/auth.js';

export const reportsRouter = Router();

const POPULATE = [
  { path: 'owner', select: 'name email role' },
  { path: 'assignedTo', select: 'name role' },
  { path: 'history.by', select: 'name role' },
];

const idOf = (ref) => (ref && ref._id ? String(ref._id) : ref ? String(ref) : null);
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const fail422 = (errors) => {
  if (Object.keys(errors).length) throw new ApiError(422, 'Please fix the highlighted fields.', { fields: errors });
};

/**
 * Shapes a report for one viewer. The server decides what each person may do and sends it as `can`,
 * so the React client only hides buttons; every route below still enforces the same rules.
 * Reporter identity (name + email) is only sent to the report's owner and to IT staff.
 */
function present(report, viewer, { withHistory = false } = {}) {
  const viewerId = viewer ? viewer.id : null;
  const isIt = viewer?.role === 'it';
  const mine = Boolean(viewerId && idOf(report.owner) === viewerId);
  const privileged = mine || isIt;
  const resolved = report.status === 'resolved';
  const confirmedByMe = Boolean(viewerId && (report.confirmedBy || []).some((u) => String(u) === viewerId));

  const out = {
    id: String(report._id),
    building: report.building,
    floor: report.floor,
    spot: report.spot,
    type: report.type,
    bars: report.bars,
    speed: report.speed,
    observedAt: report.observedAt,
    device: report.device,
    note: report.note,
    status: report.status,
    confirms: report.confirms,
    severity: report.severity,
    level: severityLevel(report.severity),
    assignedTo: report.assignedTo?.name ? { id: idOf(report.assignedTo), name: report.assignedTo.name } : null,
    resolvedAt: report.resolvedAt,
    createdAt: report.createdAt,
    updatedAt: report.updatedAt,
    mine,
    confirmedByMe,
    can: {
      confirm: Boolean(viewer) && !mine && !resolved && !confirmedByMe,
      edit: mine && !resolved,
      delete: privileged,
      triage: isIt,
      comment: privileged,
    },
  };
  if (privileged && report.owner?.email) out.reporter = { name: report.owner.name, email: report.owner.email };
  if (withHistory) {
    out.history = (report.history || []).map((e) => ({
      id: String(e._id),
      at: e.at,
      kind: e.kind,
      from: e.from,
      to: e.to,
      text: e.text,
      by: e.by ? { role: e.by.role, ...(privileged && { name: e.by.name }) } : null,
    }));
  }
  return out;
}

async function loadReport(id, { lean = false } = {}) {
  if (!mongoose.isValidObjectId(id)) throw new ApiError(400, 'A valid report id is required.');
  const query = Report.findById(id).select('+confirmedBy');
  const report = await (lean ? query.populate(POPULATE).lean() : query);
  if (!report) throw new ApiError(404, 'Report not found.');
  return report;
}

async function detail(id, viewer, status = 200, res) {
  const report = await loadReport(id, { lean: true });
  return res.status(status).json({ report: present(report, viewer, { withHistory: true }) });
}

/** Same rule as Assignments 1–2: same building + floor + normalised spot, still active, observed in the last 48 h. */
function findDuplicate({ building, floor, spot }, ignoreId = null) {
  const filter = {
    status: { $ne: 'resolved' },
    building,
    floor,
    spotKey: normaliseSpot(spot),
    observedAt: { $gte: new Date(Date.now() - DUPLICATE_HOURS * 3_600_000) },
  };
  if (ignoreId) filter._id = { $ne: ignoreId };
  return Report.findOne(filter).select('+confirmedBy').populate(POPULATE).lean();
}

function assertOwner(report, user) {
  if (idOf(report.owner) !== user.id) throw new ApiError(403, 'You can only change reports that you created.');
}

/* ------------------------------------------------------------------ reads (public) */

const SORTS = {
  severity: { severity: -1, observedAt: -1 },
  newest: { observedAt: -1 },
  confirms: { confirms: -1, severity: -1 },
  speed: { speed: 1, severity: -1 },
};
const STATUS_FILTERS = { all: null, active: { $ne: 'resolved' }, ...Object.fromEntries(STATUSES.map((s) => [s, s])) };

// GET /api/reports?q=&building=&type=&status=&sort=&mine=&assigned=&page=&limit=
reportsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const { q = '', building = 'all', type = 'all', status = 'active', sort = 'severity', mine, assigned } = req.query;
    const bad = [];
    if (typeof q !== 'string' || q.length > 60) bad.push('q');
    if (building !== 'all' && !BUILDINGS.includes(building)) bad.push('building');
    if (type !== 'all' && !TYPES.includes(type)) bad.push('type');
    if (!(status in STATUS_FILTERS)) bad.push('status');
    if (!(sort in SORTS)) bad.push('sort');
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 20);
    if (!Number.isInteger(page) || page < 1) bad.push('page');
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) bad.push('limit');
    if (bad.length) throw new ApiError(400, `Invalid query parameter(s): ${bad.join(', ')}.`);

    const filter = {};
    if (building !== 'all') filter.building = building;
    if (type !== 'all') filter.type = type;
    if (STATUS_FILTERS[status]) filter.status = STATUS_FILTERS[status];
    if (mine === 'true') {
      if (!req.user) throw new ApiError(401, 'Please sign in to see your reports.');
      filter.owner = req.user._id;
    }
    if (assigned === 'me') {
      if (req.user?.role !== 'it') throw new ApiError(403, 'Only IT support staff have assigned reports.');
      filter.assignedTo = req.user._id;
    }
    // Multi-word search: every word must match the spot, note, building name or issue type.
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
    if (words.length) {
      filter.$and = words.map((w) => {
        const re = new RegExp(escapeRegex(w), 'i');
        return {
          $or: [
            { spot: re },
            { note: re },
            { building: { $in: BUILDINGS.filter((b) => re.test(b) || re.test(BUILDING_NAMES[b])) } },
            { type: { $in: TYPES.filter((t) => re.test(TYPE_LABELS[t])) } },
          ],
        };
      });
    }

    const [total, rows] = await Promise.all([
      Report.countDocuments(filter),
      Report.find(filter)
        .select('-history +confirmedBy')
        .sort(SORTS[sort])
        .skip((page - 1) * limit)
        .limit(limit)
        .populate(POPULATE.slice(0, 2))
        .lean(),
    ]);
    res.json({
      reports: rows.map((r) => present(r, req.user)),
      total,
      page,
      pages: Math.max(1, Math.ceil(total / limit)),
    });
  }),
);

// GET /api/reports/summary: everything the map, stats bar and summary page need, computed in MongoDB.
reportsRouter.get(
  '/summary',
  asyncHandler(async (_req, res) => {
    const active = { status: { $ne: 'resolved' } };
    const weekAgo = new Date(Date.now() - 7 * 86_400_000);
    const isCritical = { $cond: [{ $gte: ['$severity', 70] }, 1, 0] };
    const [facets] = await Report.aggregate([
      {
        $facet: {
          byStatus: [{ $group: { _id: '$status', count: { $sum: 1 } } }],
          active: [
            { $match: active },
            { $group: { _id: null, count: { $sum: 1 }, critical: { $sum: isCritical }, avgSpeed: { $avg: '$speed' } } },
          ],
          buildings: [
            { $match: active },
            {
              $group: {
                _id: '$building',
                active: { $sum: 1 },
                critical: { $sum: isCritical },
                worstSeverity: { $max: '$severity' },
                totalSeverity: { $sum: '$severity' },
                avgSpeed: { $avg: '$speed' },
                confirms: { $sum: '$confirms' },
              },
            },
          ],
          types: [
            { $match: active },
            { $group: { _id: '$type', active: { $sum: 1 }, avgSeverity: { $avg: '$severity' } } },
          ],
          resolution: [
            { $match: { status: 'resolved', resolvedAt: { $ne: null } } },
            {
              $group: {
                _id: null,
                avgHours: { $avg: { $divide: [{ $subtract: ['$resolvedAt', '$observedAt'] }, 3_600_000] } },
                lastWeek: { $sum: { $cond: [{ $gte: ['$resolvedAt', weekAgo] }, 1, 0] } },
              },
            },
          ],
        },
      },
    ]);

    const statusCounts = Object.fromEntries(STATUSES.map((s) => [s, 0]));
    facets.byStatus.forEach((s) => (statusCounts[s._id] = s.count));
    const round1 = (n) => (n === null || n === undefined ? null : Math.round(n * 10) / 10);

    const buildings = BUILDINGS.map((id) => {
      const b = facets.buildings.find((x) => x._id === id);
      return {
        building: id,
        active: b?.active ?? 0,
        critical: b?.critical ?? 0,
        worstSeverity: b?.worstSeverity ?? null,
        level: b ? severityLevel(b.worstSeverity) : null,
        totalSeverity: b?.totalSeverity ?? 0,
        avgSpeed: round1(b?.avgSpeed),
        confirms: b?.confirms ?? 0,
      };
    });
    const worst = [...buildings].sort((a, b) => b.totalSeverity - a.totalSeverity)[0];
    const types = TYPES.map((t) => {
      const x = facets.types.find((y) => y._id === t);
      return { type: t, active: x?.active ?? 0, avgSeverity: round1(x?.avgSeverity) };
    });
    const a = facets.active[0];
    const r = facets.resolution[0];

    res.json({
      totals: {
        active: a?.count ?? 0,
        critical: a?.critical ?? 0,
        avgSpeed: round1(a?.avgSpeed),
        ...statusCounts,
        resolvedLastWeek: r?.lastWeek ?? 0,
        avgHoursToResolve: round1(r?.avgHours),
      },
      worstArea: worst && worst.totalSeverity > 0 ? worst.building : null,
      buildings,
      types,
    });
  }),
);

// GET /api/reports/duplicate-check?building=&floor=&spot=&ignore=: live warning while filling the form.
reportsRouter.get(
  '/duplicate-check',
  asyncHandler(async (req, res) => {
    const { building, spot, ignore } = req.query;
    const floor = Number(req.query.floor);
    if (!BUILDINGS.includes(building) || !Number.isInteger(floor) || typeof spot !== 'string' || normaliseSpot(spot).length < 2) {
      return res.json({ duplicate: null });
    }
    const ignoreId = mongoose.isValidObjectId(ignore) ? ignore : null;
    const dup = await findDuplicate({ building, floor, spot }, ignoreId);
    res.json({ duplicate: dup ? present(dup, req.user) : null });
  }),
);

// GET /api/reports/:id: one report with its timeline.
reportsRouter.get(
  '/:id',
  asyncHandler(async (req, res) => detail(req.params.id, req.user, 200, res)),
);

/* ------------------------------------------------------------------ writes (signed in) */

// POST /api/reports: any signed-in user. The reporter is the signed-in account, not a form field.
reportsRouter.post(
  '/',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { value, errors } = validateReport(req.body);
    fail422(errors);
    const dup = await findDuplicate(value);
    if (dup) throw new ApiError(409, 'This spot already has an open report. Confirm it instead.', { duplicateId: String(dup._id) });
    const report = await Report.create({
      ...value,
      owner: req.user._id,
      history: [{ kind: 'created', by: req.user._id }],
    });
    return detail(report.id, req.user, 201, res);
  }),
);

// PUT /api/reports/:id: owner only, and only while the report is not resolved.
reportsRouter.put(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const report = await loadReport(req.params.id);
    assertOwner(report, req.user);
    if (report.status === 'resolved') throw new ApiError(409, 'Resolved reports can no longer be edited.');
    const { value, errors } = validateReport(req.body);
    fail422(errors);
    const dup = await findDuplicate(value, report._id);
    if (dup) throw new ApiError(409, 'This spot already has an open report. Confirm it instead.', { duplicateId: String(dup._id) });
    report.set(value);
    report.history.push({ kind: 'edited', by: req.user._id });
    await report.save();
    return detail(report.id, req.user, 200, res);
  }),
);

// DELETE /api/reports/:id: owner or IT.
reportsRouter.delete(
  '/:id',
  requireAuth,
  asyncHandler(async (req, res) => {
    const report = await loadReport(req.params.id);
    if (req.user.role !== 'it') assertOwner(report, req.user);
    await report.deleteOne();
    res.status(204).end();
  }),
);

// POST /api/reports/:id/confirm: "Me too". Once per account, never on your own report, never on a resolved one.
reportsRouter.post(
  '/:id/confirm',
  requireAuth,
  asyncHandler(async (req, res) => {
    const report = await loadReport(req.params.id);
    if (report.status === 'resolved') throw new ApiError(409, 'Resolved reports cannot be confirmed.');
    if (idOf(report.owner) === req.user.id) throw new ApiError(409, "You can't confirm your own report.");
    // Atomic: the filter only matches if this user hasn't confirmed yet, so double clicks can't count twice.
    const updated = await Report.findOneAndUpdate(
      { _id: report._id, confirmedBy: { $ne: req.user._id }, status: { $ne: 'resolved' } },
      {
        $addToSet: { confirmedBy: req.user._id },
        $inc: { confirms: 1 },
        $push: { history: { kind: 'confirmed', by: req.user._id } },
      },
      { returnDocument: 'after' },
    );
    if (!updated) throw new ApiError(409, 'You have already counted yourself on this report.');
    await updated.save(); // re-runs the hook so severity includes the new confirmation
    return detail(report.id, req.user, 200, res);
  }),
);

// POST /api/reports/:id/comments: a short update, by the reporter or IT (new in Assignment 3).
reportsRouter.post(
  '/:id/comments',
  requireAuth,
  asyncHandler(async (req, res) => {
    const report = await loadReport(req.params.id);
    if (req.user.role !== 'it' && idOf(report.owner) !== req.user.id) {
      throw new ApiError(403, 'Only the person who reported this issue and IT staff can post updates.');
    }
    const { value, errors } = validateText(req.body?.text, { min: 2, max: 500, label: 'Update' });
    fail422(errors);
    report.history.push({ kind: 'comment', by: req.user._id, text: value });
    await report.save();
    return detail(report.id, req.user, 201, res);
  }),
);

/* ------------------------------------------------------------------ triage (IT role only) */

// PATCH /api/reports/:id/status { status, note }: resolving requires a short resolution note.
reportsRouter.patch(
  '/:id/status',
  requireRole('it'),
  asyncHandler(async (req, res) => {
    const report = await loadReport(req.params.id);
    const status = req.body?.status;
    if (!STATUSES.includes(status)) throw new ApiError(422, 'Status must be open, in-progress or resolved.', { fields: { status: 'Invalid status.' } });
    if (status === report.status) throw new ApiError(409, `This report is already ${status}.`);
    let note = '';
    if (status === 'resolved' || req.body?.note) {
      const v = validateText(req.body?.note, { field: 'note', min: 5, max: 500, label: 'Resolution note' });
      fail422(v.errors);
      note = v.value;
    }
    report.history.push({ kind: 'status', by: req.user._id, from: report.status, to: status, text: note });
    report.status = status;
    await report.save();
    return detail(report.id, req.user, 200, res);
  }),
);

// PATCH /api/reports/:id/assign { assigneeId | null }: assignee must be IT staff. Assigning an open report starts work on it.
reportsRouter.patch(
  '/:id/assign',
  requireRole('it'),
  asyncHandler(async (req, res) => {
    const report = await loadReport(req.params.id);
    if (report.status === 'resolved') throw new ApiError(409, 'Reopen the report before assigning it.');
    const assigneeId = req.body?.assigneeId ?? null;
    let assignee = null;
    if (assigneeId !== null) {
      if (!mongoose.isValidObjectId(assigneeId)) throw new ApiError(422, 'Choose a valid technician.', { fields: { assigneeId: 'Invalid id.' } });
      assignee = await User.findOne({ _id: assigneeId, role: 'it' });
      if (!assignee) throw new ApiError(422, 'Reports can only be assigned to IT support staff.', { fields: { assigneeId: 'Not an IT account.' } });
    }
    report.history.push({ kind: 'assigned', by: req.user._id, to: assignee ? assignee.name : null });
    report.assignedTo = assignee ? assignee._id : null;
    if (assignee && report.status === 'open') {
      report.history.push({ kind: 'status', by: req.user._id, from: 'open', to: 'in-progress' });
      report.status = 'in-progress';
    }
    await report.save();
    return detail(report.id, req.user, 200, res);
  }),
);
