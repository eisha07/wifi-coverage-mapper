export const BUILDINGS = [
  { id: 'gate', name: 'Main Gate' },
  { id: 'seecs', name: 'SEECS' },
  { id: 'nbs', name: 'NBS' },
  { id: 'library', name: 'Central Library' },
  { id: 'smme', name: 'SMME' },
  { id: 'sada', name: 'SADA' },
  { id: 'cafe', name: 'Concordia Café' },
  { id: 'hostels', name: 'Hostels' },
  { id: 'sports', name: 'Sports Complex' },
];

export const ISSUE_TYPES = {
  'no-signal': { label: 'No signal', weight: 50 },
  drops: { label: 'Keeps disconnecting', weight: 35 },
  slow: { label: 'Very slow', weight: 25 },
  login: { label: 'Login portal fails', weight: 20 },
};

export const DEVICES = { laptop: 'Laptop', phone: 'Phone', tablet: 'Tablet', other: 'Other' };

export const STATUS_LABELS = { open: 'Open', 'in-progress': 'In progress', resolved: 'Resolved' };

export const LEVELS = [
  { id: 'critical', label: 'Critical', min: 70, heat: 4 },
  { id: 'high', label: 'High', min: 45, heat: 3 },
  { id: 'medium', label: 'Medium', min: 25, heat: 2 },
  { id: 'low', label: 'Low', min: 0, heat: 1 },
];

export const MAX_REPORT_AGE_DAYS = 30;
export const NUST_EMAIL_PATTERN = '[\\w.%+\\-]+@(?:[\\w\\-]+\\.)*(?:nust|seecs)\\.edu\\.pk';
