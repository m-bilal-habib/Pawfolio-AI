// Small date helpers used by every screen. All dates are plain local dates.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
export const DAY_NAMES = DAYS;

export const startOfToday = (): Date => {
  const n = new Date();
  return new Date(n.getFullYear(), n.getMonth(), n.getDate());
};

export const addDays = (d: Date, n: number): Date => {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
};

/** "2026-12-06" */
export const toISO = (d: Date): string => {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
};

export const fromISO = (s: string): Date => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
};

/** ISO date n days from today (negative = past). */
export const isoFromToday = (n: number): string => toISO(addDays(startOfToday(), n));

export const diffDays = (a: Date, b: Date): number =>
  Math.round((new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime() -
    new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime()) / 86400000);

/** "Dec 6" */
export const fmtShort = (d: Date): string => `${MONTHS[d.getMonth()]} ${d.getDate()}`;
/** "Dec 6, 2026" */
export const fmtFull = (d: Date): string => `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
/** "Mon, Dec 6" */
export const fmtWeekday = (d: Date): string => `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()]} ${d.getDate()}`;
export const fmtMonthYear = (d: Date): string => `${MONTHS_LONG[d.getMonth()]} ${d.getFullYear()}`;

/** "Today", "Tomorrow", "Yesterday", "In 5 days", "3 days ago" or "Dec 6". */
export const relativeDay = (d: Date): string => {
  const n = diffDays(d, startOfToday());
  if (n === 0) return 'Today';
  if (n === 1) return 'Tomorrow';
  if (n === -1) return 'Yesterday';
  if (n > 1 && n < 14) return `In ${n} days`;
  if (n < -1 && n > -14) return `${-n} days ago`;
  return fmtShort(d);
};

/** "3 years 2 months" */
export const ageText = (birthISO: string): string => {
  const b = fromISO(birthISO);
  const t = startOfToday();
  let months = (t.getFullYear() - b.getFullYear()) * 12 + (t.getMonth() - b.getMonth());
  if (t.getDate() < b.getDate()) months -= 1;
  if (months < 0) months = 0;
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return `${m} ${m === 1 ? 'month' : 'months'}`;
  if (m === 0) return `${y} ${y === 1 ? 'year' : 'years'}`;
  return `${y} ${y === 1 ? 'year' : 'years'} ${m} ${m === 1 ? 'month' : 'months'}`;
};

/** "5:00 PM" -> minutes since midnight */
export const timeToMinutes = (t: string): number => {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(t.trim());
  if (!m) return 0;
  let h = Number(m[1]) % 12;
  if (m[3].toUpperCase() === 'PM') h += 12;
  return h * 60 + Number(m[2]);
};

export const minutesToTime = (mins: number): string => {
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${h24 >= 12 ? 'PM' : 'AM'}`;
};

export const nowTimeLabel = (): string => {
  const n = new Date();
  return minutesToTime(n.getHours() * 60 + n.getMinutes());
};

/** "3:42 PM" or "Dec 6" for chat/timestamps */
export const fmtStamp = (ts: number): string => {
  const d = new Date(ts);
  const same = diffDays(d, startOfToday()) === 0;
  return same ? minutesToTime(d.getHours() * 60 + d.getMinutes()) : fmtShort(d);
};

export const isPast = (iso: string): boolean => diffDays(fromISO(iso), startOfToday()) < 0;
