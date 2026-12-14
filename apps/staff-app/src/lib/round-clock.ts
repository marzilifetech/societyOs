/** India Standard Time is UTC+5:30 all year (no daylight saving). */
const IST_OFFSET_MS = 330 * 60_000;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * A round's running clock: "0:05", "12:05", "1:02:03". Never negative — a
 * phone whose clock is behind the server's reads 0:00, not -0:30.
 */
export function roundClock(startedAt: string, now: Date = new Date()): string {
  const start = Date.parse(startedAt);
  const total = Number.isNaN(start) ? 0 : Math.max(0, Math.floor((now.getTime() - start) / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}

/** "Took 25 min", "Took 1 h 5 min", "Took under a minute"; null without a duration. */
export function tookWords(min: number | null | undefined): string | null {
  if (min === null || min === undefined || Number.isNaN(min)) return null;
  if (min < 1) return 'Took under a minute';
  if (min < 60) return `Took ${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `Took ${h} h ${m} min` : `Took ${h} h`;
}

/**
 * When a round started, in India time: "Mon 14 Dec · 9:05 pm". Computed by
 * hand, not with toLocaleString, so a phone set to another zone or without
 * the en-IN locale still shows the society's time.
 */
export function roundStartLabel(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const ist = new Date(ms + IST_OFFSET_MS);
  const hours = ist.getUTCHours();
  const h12 = hours % 12 === 0 ? 12 : hours % 12;
  const ampm = hours < 12 ? 'am' : 'pm';
  return `${WEEKDAYS[ist.getUTCDay()]} ${ist.getUTCDate()} ${MONTHS[ist.getUTCMonth()]} · ${h12}:${pad(ist.getUTCMinutes())} ${ampm}`;
}
