/**
 * How long since `since`, in words a guard reads at a glance: "5 min",
 * "1 h 35 min", "2 d 4 h". Null for under a minute, a time in the future, or
 * one that cannot be read — the caller says "just now" or nothing.
 */
export function elapsedWords(
  since: string | null | undefined,
  now: Date = new Date(),
): string | null {
  const start = since ? Date.parse(since) : Number.NaN;
  if (Number.isNaN(start)) return null;
  const mins = Math.floor((now.getTime() - start) / 60_000);
  if (mins < 1) return null;
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    const m = mins % 60;
    return m ? `${hours} h ${m} min` : `${hours} h`;
  }
  const days = Math.floor(hours / 24);
  const h = hours % 24;
  return h ? `${days} d ${h} h` : `${days} d`;
}
