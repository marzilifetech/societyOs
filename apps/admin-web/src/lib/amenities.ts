/**
 * The admin Amenities form. Hours, slot length and price are kept by the API
 * in the amenity's `rules` (the model has no columns for them yet), and it
 * checks only their shape, so the rules that make an amenity bookable live
 * here.
 */

export interface AmenityForm {
  name: string;
  description: string;
  /** HH:mm, 24-hour. */
  openTime: string;
  closeTime: string;
  slotDurationMin: string;
  capacity: string;
  /** Rupees; blank is free. */
  pricePerSlot: string;
}

export const EMPTY_AMENITY: AmenityForm = {
  name: '',
  description: '',
  openTime: '06:00',
  closeTime: '22:00',
  slotDurationMin: '60',
  capacity: '10',
  pricePerSlot: '0',
};

type AmenityErrors = Partial<Record<keyof AmenityForm, string>>;

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const isWhole = (s: string) => /^\d+$/.test(s.trim());

export function amenityErrors(form: AmenityForm): AmenityErrors {
  const errors: AmenityErrors = {};
  const name = form.name.trim();
  if (name.length < 2 || name.length > 100) errors.name = 'Give it a name, 2 to 100 characters.';

  const opens = HHMM.test(form.openTime);
  const closes = HHMM.test(form.closeTime);
  if (!opens) errors.openTime = 'Choose an opening time.';
  if (!closes) errors.closeTime = 'Choose a closing time.';
  const openFor = opens && closes ? minutesOf(form.closeTime) - minutesOf(form.openTime) : null;
  if (openFor !== null && openFor <= 0) errors.closeTime = 'Choose a closing time after it opens.';

  const slot = Number(form.slotDurationMin);
  if (!isWhole(form.slotDurationMin) || slot < 5 || slot > 720) {
    errors.slotDurationMin = 'Between 5 and 720 minutes.';
  } else if (openFor !== null && openFor > 0 && slot > openFor) {
    errors.slotDurationMin = 'A slot cannot be longer than the hours it is open.';
  }

  if (!isWhole(form.capacity) || Number(form.capacity) < 1) {
    errors.capacity = 'At least 1 person, as a whole number.';
  }

  const price = form.pricePerSlot.trim();
  if (price && !/^\d+(\.\d{1,2})?$/.test(price)) {
    errors.pricePerSlot = 'An amount in rupees, like 200 or 150.50. Leave 0 for free.';
  }
  return errors;
}

export function amenityPayload(form: AmenityForm) {
  return {
    name: form.name.trim(),
    description: form.description.trim(),
    openTime: form.openTime,
    closeTime: form.closeTime,
    slotDurationMin: Number(form.slotDurationMin),
    capacity: Number(form.capacity),
    pricePerSlot: Number(form.pricePerSlot.trim() || 0),
  };
}

/** The form for a saved amenity; whatever was never set takes the default. */
export function amenityFormFrom(a: {
  name: string;
  description?: string | null;
  capacity: number;
  openTime?: string;
  closeTime?: string;
  slotDurationMin?: number;
  pricePerSlot?: number;
}): AmenityForm {
  return {
    name: a.name,
    description: a.description ?? '',
    openTime: a.openTime ?? EMPTY_AMENITY.openTime,
    closeTime: a.closeTime ?? EMPTY_AMENITY.closeTime,
    slotDurationMin: String(a.slotDurationMin ?? EMPTY_AMENITY.slotDurationMin),
    capacity: String(a.capacity),
    pricePerSlot: String(a.pricePerSlot ?? 0),
  };
}
