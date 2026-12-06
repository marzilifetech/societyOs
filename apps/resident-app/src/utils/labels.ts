/**
 * Codes the resident screens printed as they came: "Flat A-101 · OWNER",
 * domestic help "COOK", vehicles "TWO WHEELER".
 */

/** "Owner" / "Tenant"; '' for anything else (nothing is shown). */
export function residentTypeLabel(type: string | null | undefined): string {
  if (type === 'OWNER') return 'Owner';
  if (type === 'TENANT') return 'Tenant';
  return '';
}

const HELP_ROLES: Record<string, string> = {
  COOK: 'Cook',
  MAID: 'Maid',
  DRIVER: 'Driver',
  GARDENER: 'Gardener',
  OTHER: 'Other',
};

/** A domestic help's role in words; an unknown value as it is. */
export function domesticHelpRoleLabel(role: string | null | undefined): string {
  return HELP_ROLES[role ?? ''] ?? role ?? '';
}

// The labels the Vehicles add form uses (vehicles/index.tsx VEHICLE_TYPES).
const VEHICLE_TYPES: Record<string, string> = {
  CAR: 'Car',
  TWO_WHEELER: 'Two Wheeler',
  SUV: 'SUV',
};

/** A vehicle type as the add form names it — "SUV", not "Suv". */
export function vehicleTypeLabel(type: string | null | undefined): string {
  return VEHICLE_TYPES[type ?? ''] ?? (type ?? '').replace(/_/g, ' ');
}
