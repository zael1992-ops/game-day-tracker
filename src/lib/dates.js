// Small date helpers for schedules. Dates are 'YYYY-MM-DD' strings in the
// phone's local time; times are 'HH:MM'.

export function toDateStr(d) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseDateStr(s) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s, n) {
  const d = parseDateStr(s);
  d.setDate(d.getDate() + n);
  return toDateStr(d);
}

// First date on or after `s` that falls on `weekday` (0 Sunday).
export function nextWeekday(s, weekday) {
  const d = parseDateStr(s);
  while (d.getDay() !== weekday) d.setDate(d.getDate() + 1);
  return toDateStr(d);
}

export function weekdayOf(s) {
  return parseDateStr(s).getDay();
}

// '2026-12-09' + '20:00' -> ISO timestamp in the phone's time zone.
export function combine(dateStr, timeStr) {
  const [h, m] = (timeStr || '00:00').split(':').map(Number);
  const d = parseDateStr(dateStr);
  d.setHours(h || 0, m || 0, 0, 0);
  return d.toISOString();
}

export function timeOf(iso) {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatDay(s) {
  return parseDateStr(s).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

export function formatTime(iso) {
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

// "20:00, 9:30pm , 21" -> ['20:00', '21:00', '21:30'] (sorted, cleaned).
export function parseTimeSlots(text) {
  const out = new Set();
  for (const raw of text.split(/[,\s]+/)) {
    const m = raw.trim().toLowerCase().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/);
    if (!m) continue;
    let h = Number(m[1]);
    const min = Number(m[2] || 0);
    if (m[3] === 'pm' && h < 12) h += 12;
    if (m[3] === 'am' && h === 12) h = 0;
    if (h > 23 || min > 59) continue;
    out.add(`${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`);
  }
  return [...out].sort();
}
