import type { StaffMember } from '@prisma/client';

/** A guard: the Security department, or a staff member with the SECURITY category. */
export function isSecurityStaff(staff: Pick<StaffMember, 'categories' | 'department'>): boolean {
  const dept = staff.department?.toUpperCase() ?? '';
  if (dept === 'SECURITY') return true;
  return staff.categories.some((c) => c.toUpperCase() === 'SECURITY');
}
