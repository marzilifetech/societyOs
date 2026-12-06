export type SocietyOption = { id: string; name: string; city?: string };

/**
 * The societies a search on the Care sign-in page should show. Every word
 * typed must appear in the name or the city, so "marzi pune" finds Marzi
 * Senior Living in Pune; an empty search shows them all.
 */
export function filterSocieties(list: SocietyOption[], query: string): SocietyOption[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return list;
  return list.filter((s) => {
    const haystack = [s.name, s.city].filter(Boolean).join(' ').toLowerCase();
    return words.every((w) => haystack.includes(w));
  });
}
