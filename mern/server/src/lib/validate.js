// Server-side validation. Same rules and messages as validate_report() in Assignment 2. Never trust the browser.
import { BUILDINGS, TYPES, DEVICES, MAX_AGE_DAYS, NUST_EMAIL } from './rules.js';

const isNumber = (v) => typeof v === 'number' && Number.isFinite(v);

/** Returns { value, errors }. `errors` is an object of field → message; empty when valid. */
export function validateReport(input = {}, now = Date.now()) {
  const errors = {};
  const value = {};

  value.building = input.building;
  if (!BUILDINGS.includes(input.building)) errors.building = 'Choose a valid building.';

  let floor = input.floor;
  if (typeof floor === 'string' && /^-?\d+$/.test(floor)) floor = Number(floor);
  if (!Number.isInteger(floor) || floor < -1 || floor > 6) errors.floor = 'Floor must be a whole number from -1 to 6.';
  value.floor = floor;

  const spot = typeof input.spot === 'string' ? input.spot.replace(/\s+/g, ' ').trim() : '';
  if (spot.length < 2 || spot.length > 40) errors.spot = 'Room or spot must be 2 to 40 characters.';
  value.spot = spot;

  value.type = input.type;
  if (!TYPES.includes(input.type)) errors.type = 'Choose a valid issue type.';

  if (!Number.isInteger(input.bars) || input.bars < 0 || input.bars > 4) {
    errors.bars = 'Signal bars must be a whole number from 0 to 4.';
  }
  value.bars = input.bars;

  let speed = input.speed;
  if (!isNumber(speed) || speed < 0 || speed > 1000) {
    errors.speed = 'Speed must be a number from 0 to 1000 Mbps.';
    speed = 0;
  }
  value.speed = Math.round(speed * 10) / 10;
  if (value.type === 'no-signal' && value.speed > 0) errors.speed = '"No signal" means 0 Mbps.';

  const ts = typeof input.observedAt === 'string' ? Date.parse(input.observedAt) : NaN;
  if (Number.isNaN(ts)) errors.observedAt = 'Enter a valid date and time.';
  else if (ts > now + 5 * 60_000) errors.observedAt = "The time can't be in the future.";
  else if (ts < now - MAX_AGE_DAYS * 86_400_000) errors.observedAt = `Only report problems from the last ${MAX_AGE_DAYS} days.`;
  value.observedAt = Number.isNaN(ts) ? null : new Date(ts);

  value.device = input.device;
  if (!DEVICES.includes(input.device)) errors.device = 'Choose a valid device.';

  const note = input.note === undefined || input.note === null ? '' : input.note;
  if (typeof note !== 'string') errors.note = 'Note must be text.';
  else if (note.trim().length > 280) errors.note = 'Note must be 280 characters or fewer.';
  value.note = typeof note === 'string' ? note.trim() : '';

  return { value, errors };
}

export function validateRegistration(input = {}) {
  const errors = {};
  const name = typeof input.name === 'string' ? input.name.replace(/\s+/g, ' ').trim() : '';
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : '';
  const password = typeof input.password === 'string' ? input.password : '';

  if (name.length < 2 || name.length > 60) errors.name = 'Name must be 2 to 60 characters.';
  if (!NUST_EMAIL.test(email) || email.length > 120) errors.email = 'Use your NUST email, e.g. name@seecs.edu.pk.';
  if (password.length < 8 || password.length > 72) errors.password = 'Password must be 8 to 72 characters.';
  else if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) errors.password = 'Password needs at least one letter and one number.';

  return { value: { name, email, password }, errors };
}

export function validateText(text, { field = 'text', min = 1, max = 500, label = 'Text' } = {}) {
  const clean = typeof text === 'string' ? text.trim() : '';
  if (clean.length < min || clean.length > max) {
    return { value: clean, errors: { [field]: `${label} must be ${min} to ${max} characters.` } };
  }
  return { value: clean, errors: {} };
}
