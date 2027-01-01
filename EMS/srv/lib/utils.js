const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DAY_MS = 24 * 60 * 60 * 1000;
const ANNUAL_LEAVE_ALLOWANCE = 20;

function extractId(param) {
  return typeof param === 'object' && param !== null ? param.ID : param;
}

function parseIsoDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const d = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value ? null : d;
}

function formatUtcDate(date) {
  return date.toISOString().slice(0, 10);
}

function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function fullNameOf(emp) {
  return [emp.firstName, emp.lastName].filter(Boolean).join(' ');
}

function isValidEmail(value) {
  return typeof value === 'string' && EMAIL_RE.test(value.trim());
}

module.exports = {
  DAY_MS,
  ANNUAL_LEAVE_ALLOWANCE,
  extractId,
  parseIsoDate,
  formatUtcDate,
  round2,
  fullNameOf,
  isValidEmail,
};
