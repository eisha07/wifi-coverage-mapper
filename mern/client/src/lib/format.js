import { BUILDINGS, ISSUE_TYPES, LEVELS } from './constants.js';

/** Same formula as the server and Assignments 1–2. Used only for the live preview; the server's score is final. */
export function calculateSeverity({ type, bars, speed, confirms = 0 }) {
  const typeWeight = ISSUE_TYPES[type]?.weight ?? 0;
  let speedPenalty = 0;
  if (speed < 1) speedPenalty = 20;
  else if (speed < 5) speedPenalty = 12;
  else if (speed < 15) speedPenalty = 5;
  return Math.min(100, typeWeight + (4 - bars) * 10 + speedPenalty + Math.min(confirms * 5, 20));
}

export const levelFor = (score) => LEVELS.find((l) => score >= l.min);
export const levelById = (id) => LEVELS.find((l) => l.id === id);

export function buildingName(id) {
  return BUILDINGS.find((b) => b.id === id)?.name ?? 'Unknown building';
}

export function floorLabel(floor) {
  if (floor === 0) return 'Ground floor';
  if (floor < 0) return 'Basement';
  return `Floor ${floor}`;
}

export function timeAgo(iso, now = Date.now()) {
  const minutes = Math.round((now - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

export function toLocalInputValue(date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
