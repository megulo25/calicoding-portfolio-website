// Date helpers. All "dates" in the data are ISO calendar dates (YYYY-MM-DD)
// in local time; timestamps (createdAt on requests etc.) may be full ISO
// date-times. Everything here is pure; `today` is always passed in so tests
// can pin it.

const DAY_MS = 86400000;

/**
 * Today's date as YYYY-MM-DD in Megulo's time zone. (Local Pulse used the
 * Mac's clock; the Worker runs in UTC, so the zone is named here.)
 */
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' });
export function todayISO(now = new Date()) {
  return TODAY.format(now);
}

/** Take the date part of an ISO date or date-time ("2026-11-20T10:00:00Z" -> "2026-11-20"). */
export function dateOnly(value) {
  if (typeof value !== 'string' || value.length < 10) return '';
  const s = value.slice(0, 10);
  return isValidDate(s) ? s : '';
}

export function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const t = Date.parse(value + 'T00:00:00Z');
  return !Number.isNaN(t);
}

export function isValidDateOrDateTime(value) {
  if (typeof value !== 'string') return false;
  if (isValidDate(value)) return true;
  return /^\d{4}-\d{2}-\d{2}T/.test(value) && !Number.isNaN(Date.parse(value));
}

function toUTCms(dateStr) {
  return Date.parse(dateOnly(dateStr) + 'T00:00:00Z');
}

/** Whole days from a to b (b - a). Accepts dates or date-times. */
export function daysBetween(a, b) {
  if (!dateOnly(a) || !dateOnly(b)) return 0;
  return Math.round((toUTCms(b) - toUTCms(a)) / DAY_MS);
}

export function addDays(dateStr, n) {
  const t = toUTCms(dateStr) + n * DAY_MS;
  return new Date(t).toISOString().slice(0, 10);
}

/** a > b comparing calendar dates; empty values are never "after". */
export function isAfter(a, b) {
  const da = dateOnly(a);
  const db = dateOnly(b);
  if (!da) return false;
  if (!db) return true;
  return da > db;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-11-20" -> "Nov 20, 2026" (or "Nov 20" when short). */
export function formatDate(value, { short = false } = {}) {
  const d = dateOnly(value);
  if (!d) return '—';
  const [y, m, day] = d.split('-').map(Number);
  return short ? `${MONTHS[m - 1]} ${day}` : `${MONTHS[m - 1]} ${day}, ${y}`;
}

export function nowISO() {
  return new Date().toISOString();
}
