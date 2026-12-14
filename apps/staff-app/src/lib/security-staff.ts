/** Staff profile fields used to detect gate/security persona. */
export type SecurityStaffProfile = {
  categories?: string[];
  department?: string | null;
};

/** In an area (Security, Housekeeping, …) by department or by category, any case. */
function inArea(profile: SecurityStaffProfile | null | undefined, area: string): boolean {
  if (!profile) return false;
  if ((profile.department?.toUpperCase() ?? '') === area) return true;
  return (profile.categories ?? []).some((c) => c.toUpperCase() === area);
}

export function isSecurityStaff(profile?: SecurityStaffProfile | null): boolean {
  return inArea(profile, 'SECURITY');
}

/** Housekeeping staff collect residents' laundry. */
export function isHousekeepingStaff(profile?: SecurityStaffProfile | null): boolean {
  return inArea(profile, 'HOUSEKEEPING');
}
