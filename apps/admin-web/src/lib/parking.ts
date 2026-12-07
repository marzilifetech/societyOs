/** The admin Parking page's slot types, filters and guest form. */
import { humanizeEnum } from '@/lib/display';

/** The API's ParkingSlotType. CAR, BIKE, EV and HANDICAPPED were offered and never existed. */
export const SLOT_TYPES = ['OWNED', 'VISITOR'] as const;

const TYPE_LABEL: Record<string, string> = {
  OWNED: 'Allotted to a flat',
  VISITOR: 'Visitor bay',
};

export function slotTypeLabel(type: string): string {
  return TYPE_LABEL[type] ?? (humanizeEnum(type) || '—');
}

export type SlotTypeFilter = 'ALL' | (typeof SLOT_TYPES)[number];
export type SlotStateFilter = 'ALL' | 'FREE' | 'TAKEN';

export function filterSlots<S extends { type: string; isOccupied: boolean }>(
  slots: S[],
  type: SlotTypeFilter,
  state: SlotStateFilter,
): S[] {
  return slots.filter(
    (s) =>
      (type === 'ALL' || s.type === type) &&
      (state === 'ALL' || (state === 'FREE' ? !s.isOccupied : s.isOccupied)),
  );
}

export function guestErrors(form: { vehiclePlate: string }): { vehiclePlate?: string } {
  return form.vehiclePlate.trim() ? {} : { vehiclePlate: 'Enter the number plate.' };
}
