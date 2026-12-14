import { flatLabel, type ResidentBrief } from '@societyos/api-client';

/** GET /medical/doctor/me — the signed-in doctor's own record. */
export type DoctorMe = {
  id: string;
  name: string;
  designation?: string | null;
  isAvailable: boolean;
  availableDays: string[];
  timeSlots: string[];
};

/** A row of GET /medical/doctor/my-appointments; `date` is the IST day (@db.Date). */
export type DoctorAppointment = {
  id: string;
  date: string;
  timeSlot: string;
  status: string;
  notes?: string | null;
  resident?: ResidentBrief | null;
};

export const DOCTOR_ME_KEY = ['doctor', 'me'] as const;
export const DOCTOR_APPOINTMENTS_KEY = ['doctor', 'appointments'] as const;

/** The weekday names the booking flow reads (SetDoctorSlotsDto), in week order. */
export const DOCTOR_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

const IST_OFFSET_MS = 330 * 60_000;
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** True when the appointment is on today's date in India, whatever the phone's zone. */
export function isTodayInIndia(date: string, now = Date.now()): boolean {
  return date.slice(0, 10) === new Date(now + IST_OFFSET_MS).toISOString().slice(0, 10);
}

/** "Mon 14 Dec" for an appointment's IST day. */
export function appointmentDay(date: string): string {
  const d = new Date(`${date.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) return '';
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "A-101 · Asha Rao", whichever of the two is known; "Patient" if neither. */
export function patientLine(a: DoctorAppointment): string {
  return (
    [flatLabel(a.resident?.flat), a.resident?.user?.name].filter(Boolean).join(' · ') || 'Patient'
  );
}

/** The status in words, with its tone. */
export function appointmentStatus(status: string): {
  label: string;
  tone: 'warning' | 'success' | 'danger' | 'neutral';
} {
  if (status === 'BOOKED') return { label: 'Booked', tone: 'warning' };
  if (status === 'COMPLETED') return { label: 'Completed', tone: 'success' };
  if (status === 'CANCELLED') return { label: 'Cancelled', tone: 'danger' };
  return { label: status, tone: 'neutral' };
}

/** HH:MM, 24-hour — what SetDoctorSlotsDto accepts. */
export function isTimeSlot(value: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

/** The server's message, or a plain fallback. */
export function errorText(err: unknown): string {
  return err instanceof Error && err.message ? err.message : 'Please try again.';
}
