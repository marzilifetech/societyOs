/**
 * Typed amounts or hours, as numbers for the society's config: a blank field
 * clears the value (null), anything negative or not a number is refused with
 * the field's name. The settings page's billing and SLA sections each had a
 * copy of this.
 */
export function toNumericConfig(
  data: Record<string, string>,
  invalidMessage: string,
): Record<string, number | null> {
  const numericData: Record<string, number | null> = {};
  for (const [key, raw] of Object.entries(data)) {
    if (raw === '') {
      numericData[key] = null;
      continue;
    }
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) throw new Error(`${invalidMessage} for ${key}`);
    numericData[key] = n;
  }
  return numericData;
}
