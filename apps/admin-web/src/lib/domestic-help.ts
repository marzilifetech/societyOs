/** The admin Domestic help directory's roles. */

/** The API's DomesticHelpRole. NANNY was offered and never existed. */
export const DOMESTIC_ROLES = ['COOK', 'MAID', 'DRIVER', 'GARDENER', 'OTHER'] as const;
export type DomesticRole = (typeof DOMESTIC_ROLES)[number];

export function roleCounts(helpers: { role: string }[]): Record<'ALL' | DomesticRole, number> {
  const counts = { ALL: helpers.length } as Record<'ALL' | DomesticRole, number>;
  for (const role of DOMESTIC_ROLES) counts[role] = helpers.filter((h) => h.role === role).length;
  return counts;
}
