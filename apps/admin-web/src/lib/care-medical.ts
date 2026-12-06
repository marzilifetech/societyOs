import type { StatusTone } from '@marzi/ui-core';

/**
 * The Care portal's appointment rules: types for the /medical endpoints and
 * the pure helpers its screens share. Presentational pieces live beside the
 * screens in app/care/medical/_components.tsx.
 */

export type AppointmentStatus = 'BOOKED' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'NO_SHOW';

export interface Doctor {
  id: string;
  name: string;
  specialization?: string;
  designation?: string;
  qualification?: string;
  qualifications?: string;
  rating?: number;
  nextSlot?: string;
  photoUrl?: string;
  isAvailable?: boolean;
}

export interface Review {
  id: string;
  rating: number;
  comment?: string;
  residentName?: string;
  createdAt?: string;
}

export interface DoctorDetail extends Doctor {
  bio?: string;
  availableDays?: string[];
  avgRating?: number;
  ratingCount?: number;
  reviews?: Review[];
}

export interface EmergencyContact {
  id: string;
  name: string;
  phone: string;
  role?: string;
}

export interface Slot {
  timeSlot: string;
  available: boolean;
}

export interface Appointment {
  id: string;
  doctor?: { name?: string; designation?: string; specialization?: string };
  doctorId?: string;
  date: string;
  timeSlot: string;
  status: AppointmentStatus;
  notes?: string;
  reason?: string;
  rating?: number;
  cancellable?: boolean;
}

export const CANCEL_REASONS = [
  'Booked by mistake',
  'Feeling better now',
  'Appointment not needed',
  'Can’t make this time',
] as const;

/** Doctor's primary label — specialization or designation, whichever exists. */
export function doctorSpeciality(d?: {
  specialization?: string;
  designation?: string;
}): string | undefined {
  return d?.specialization ?? d?.designation;
}

/** Doctor's qualification line — either spelling the backend may use. */
export function doctorQualification(d?: {
  qualification?: string;
  qualifications?: string;
}): string | undefined {
  return d?.qualification ?? d?.qualifications;
}

export const isUpcoming = (s: AppointmentStatus) => s === 'BOOKED' || s === 'CONFIRMED';

export function statusMeta(status: AppointmentStatus): { tone: StatusTone; label: string } {
  switch (status) {
    case 'BOOKED':
    case 'CONFIRMED':
      return { tone: 'info', label: 'Upcoming' };
    case 'COMPLETED':
      return { tone: 'success', label: 'Completed' };
    case 'CANCELLED':
      return { tone: 'danger', label: 'Cancelled' };
    case 'NO_SHOW':
      return { tone: 'neutral', label: 'Missed' };
    default:
      return { tone: 'neutral', label: status };
  }
}

const SUMMARY: Record<AppointmentStatus, { title: string; body: string }> = {
  BOOKED: {
    title: 'Appointment booked',
    body: 'You can reschedule or cancel it below if your plans change.',
  },
  CONFIRMED: {
    title: 'Appointment booked',
    body: 'You can reschedule or cancel it below if your plans change.',
  },
  COMPLETED: { title: 'Appointment completed', body: 'We hope the visit went well.' },
  CANCELLED: { title: 'Appointment cancelled', body: 'This appointment won’t go ahead.' },
  NO_SHOW: {
    title: 'Appointment missed',
    body: 'This visit was marked as missed. You can book another.',
  },
};

/** The headline over an appointment's details, and the tone of its icon. */
export function appointmentSummary(status: AppointmentStatus): {
  title: string;
  body: string;
  tone: StatusTone;
} {
  const copy = SUMMARY[status] ?? { title: 'Appointment', body: '' };
  return { ...copy, tone: statusMeta(status).tone };
}

/** Book with the same doctor when we know who that was. */
export function bookAgainHref(apt: { doctorId?: string }): string {
  return apt.doctorId ? `/care/medical/book?doctorId=${apt.doctorId}` : '/care/medical/book';
}

/** Local YYYY-MM-DD for a Date (avoids the UTC off-by-one). */
function toLocalIso(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** A bare YYYY-MM-DD read as that calendar day here, not as UTC midnight. */
function parseDay(iso: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(iso);
}

export interface DateOption {
  /** "Today", then the weekday's abbreviation: what the strip shows. */
  label: string;
  /** The day of the month. */
  day: string;
  /** "Friday 1 January": what a screen reader hears. */
  fullLabel: string;
  /** YYYY-MM-DD. */
  value: string;
}

const weekday = (d: Date, style: 'short' | 'long') =>
  d.toLocaleDateString('en-IN', { weekday: style });
const monthName = (d: Date) => d.toLocaleDateString('en-IN', { month: 'long' });

/** The date strip: a week starting today. */
export function dateOptions(now: Date, days = 7): DateOption[] {
  return Array.from({ length: days }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i);
    const full = `${weekday(d, 'long')} ${d.getDate()} ${monthName(d)}`;
    return {
      label: i === 0 ? 'Today' : weekday(d, 'short'),
      day: String(d.getDate()),
      fullLabel: i === 0 ? `Today, ${full}` : full,
      value: toLocalIso(d),
    };
  });
}

/** Minutes into the day for "9:30 AM" or "16:30"; null when there is no time. */
export function slotMinutes(slot: string): number | null {
  const m = slot.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (!m) return null;
  let hours = parseInt(m[1], 10);
  const minutes = parseInt(m[2], 10);
  const meridiem = m[3]?.toUpperCase();
  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

/** Today's slots that have not started yet; another day's are all kept. */
export function removePastSlots(slots: Slot[], dateIso: string, now: Date): Slot[] {
  if (dateIso !== toLocalIso(now)) return slots;
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  return slots.filter((slot) => {
    const minutes = slotMinutes(slot.timeSlot);
    return minutes === null || minutes > nowMinutes;
  });
}

/** The ISO start of a slot on a YYYY-MM-DD day, in local time. */
export function toStartIso(date: string, slot: string): string {
  const d = parseDay(date);
  const minutes = slotMinutes(slot);
  if (minutes !== null) d.setHours(Math.floor(minutes / 60), minutes % 60, 0, 0);
  return d.toISOString();
}

/** "14 December 2026, 10:00 AM"; what it was given when the date is unreadable. */
export function fmtDateTime(iso: string, slot?: string): string {
  const d = parseDay(iso);
  if (isNaN(d.getTime())) return slot ? `${iso}, ${slot}` : iso;
  const base = `${d.getDate()} ${monthName(d)} ${d.getFullYear()}`;
  return slot ? `${base}, ${slot}` : base;
}
