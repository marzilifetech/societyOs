import { formatINR } from '@marzi/ui-core';

/**
 * An amenity as `GET /amenities` gives it: the opening hours, slot length and
 * price are unpacked by the server from the schedule an admin sets.
 */
export type Amenity = {
  id: string;
  name: string;
  description?: string | null;
  availableFrom: string;
  availableTo: string;
  capacity: number;
  slotDurationMin?: number | null;
  /** The price of one slot, despite the name. */
  pricePerHour: number;
};

export type BookedSlot = { startSlot: string; endSlot: string };

export type AmenityBooking = {
  id: string;
  date: string;
  startSlot: string;
  endSlot: string;
  status: string;
  amenity: { id?: string; name: string };
};

export const AMENITIES_KEY = ['amenities'] as const;
export const MY_BOOKINGS_KEY = ['amenity-bookings-my'] as const;

const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + (m || 0);
};
const toHHMM = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;

/** "18:00" → "6:00 pm". */
export function timeLabel(hhmm: string): string {
  const total = toMinutes(hhmm);
  const h = Math.floor(total / 60) % 24;
  const m = String(total % 60).padStart(2, '0');
  return `${h % 12 || 12}:${m} ${h < 12 ? 'am' : 'pm'}`;
}

export const slotLabel = (start: string, end: string) => `${timeLabel(start)} to ${timeLabel(end)}`;

const slotMinutes = (amenity: Pick<Amenity, 'slotDurationMin'>) =>
  amenity.slotDurationMin && amenity.slotDurationMin > 0 ? amenity.slotDurationMin : 60;

/** Every slot between opening and closing that ends by closing time. */
export function buildSlots(
  amenity: Pick<Amenity, 'availableFrom' | 'availableTo' | 'slotDurationMin'>,
) {
  const step = slotMinutes(amenity);
  const close = toMinutes(amenity.availableTo || '22:00');
  const slots: { start: string; end: string }[] = [];
  for (let t = toMinutes(amenity.availableFrom || '06:00'); t + step <= close; t += step) {
    slots.push({ start: toHHMM(t), end: toHHMM(t + step) });
  }
  return slots;
}

/** Whether a slot starts before `now` (only meaningful for today). */
export const hasStarted = (start: string, now: Date) =>
  toMinutes(start) <= now.getHours() * 60 + now.getMinutes();

/** Overlaps any of `booked` (times are zero-padded, so they compare as text). */
export const overlapsBooking = (slot: { start: string; end: string }, booked: BookedSlot[]) =>
  booked.some((b) => b.startSlot < slot.end && b.endSlot > slot.start);

/**
 * "Open 6:00 am to 10:00 pm · Up to 20 people · ₹200 an hour". The price is
 * per slot; a slot is an hour unless the admin set another length.
 */
export function amenitySummary(amenity: Amenity): string {
  const step = slotMinutes(amenity);
  const per = step === 60 ? 'an hour' : `for ${step} min`;
  return [
    `Open ${slotLabel(amenity.availableFrom, amenity.availableTo)}`,
    amenity.capacity > 0 ? `Up to ${amenity.capacity} people` : null,
    amenity.pricePerHour > 0 ? `${formatINR(amenity.pricePerHour)} ${per}` : 'Free',
  ]
    .filter(Boolean)
    .join(' · ');
}
