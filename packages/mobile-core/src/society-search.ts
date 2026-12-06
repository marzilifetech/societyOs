/** A society as "Find your society" lists it. The city can be missing. */
export type SocietyOption = { id: string; name: string; city?: string | null };

/**
 * The societies a search should show. Every word typed must appear in the
 * name or the city, so "marzi pune" finds Marzi Senior Living in Pune; an
 * empty search shows them all. A missing city is skipped, never read as text.
 */
export function filterSocieties<T extends SocietyOption>(
  list: readonly T[] | undefined,
  query: string,
): T[] {
  if (!list) return [];
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [...list];
  return list.filter((s) => {
    const haystack = [s.name, s.city].filter(Boolean).join(' ').toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
}
