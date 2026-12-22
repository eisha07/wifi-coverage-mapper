// Domain rules carried forward unchanged from Assignments 1 and 2 (js/app.js, api/bootstrap.php).

export const BUILDINGS = ['gate', 'seecs', 'nbs', 'library', 'smme', 'sada', 'cafe', 'hostels', 'sports'];
export const TYPES = ['no-signal', 'drops', 'slow', 'login'];
export const DEVICES = ['laptop', 'phone', 'tablet', 'other'];
export const STATUSES = ['open', 'in-progress', 'resolved'];
export const ROLES = ['reporter', 'it'];

export const MAX_AGE_DAYS = 30;
export const DUPLICATE_HOURS = 48;
export const NUST_EMAIL = /^[\w.%+-]+@([\w-]+\.)*(nust|seecs)\.edu\.pk$/i;

export const BUILDING_NAMES = {
  gate: 'Main Gate', seecs: 'SEECS', nbs: 'NBS', library: 'Central Library', smme: 'SMME',
  sada: 'SADA', cafe: 'Concordia Café', hostels: 'Hostels', sports: 'Sports Complex',
};
export const TYPE_LABELS = {
  'no-signal': 'No signal', drops: 'Keeps disconnecting', slow: 'Very slow', login: 'Login portal fails',
};

const TYPE_WEIGHTS ={ 'no-signal': 50, drops: 35, slow: 25, login: 20 };

/** score = typeWeight + (4 − bars) × 10 + speedPenalty + min(confirms × 5, 20), capped at 100 */
export function calculateSeverity({ type, bars, speed, confirms = 0 }) {
  const typeWeight = TYPE_WEIGHTS[type] ?? 0;
  const barPenalty = (4 - bars) * 10;
  let speedPenalty = 0;
  if (speed < 1) speedPenalty = 20;
  else if (speed < 5) speedPenalty = 12;
  else if (speed < 15) speedPenalty = 5;
  return Math.min(100, typeWeight + barPenalty + speedPenalty + Math.min(confirms * 5, 20));
}

export function severityLevel(score) {
  if (score >= 70) return 'critical';
  if (score >= 45) return 'high';
  if (score >= 25) return 'medium';
  return 'low';
}

/** "Lab-3", "lab 3" and " LAB  3 " all become "lab 3". */
export function normaliseSpot(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
