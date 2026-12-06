/**
 * Marzi's events, as the backend sends them for the Marzi tab
 * (GET /marzi-events, GET /marzi-events/:id), and how they read.
 *
 * Times arrive as real instants and are shown in India time whatever the
 * phone's zone, like every other time in the app (see @marzi/ui-core format).
 */
import { formatINR } from '@marzi/ui-core';

export interface MarziEvent {
  id: string;
  title: string;
  tagline: string | null;
  imageUrl: string | null;
  startsAt: string | null;
  city: string | null;
  venue: string | null;
  /** GST included. For a tiered event, its lowest ticket. */
  priceRupees: number | null;
  free: boolean;
  tiered: boolean;
  seatsLeft: number | null;
  soldOut: boolean;
  booked: boolean;
  badge: string | null;
  eyebrow: string | null;
  /** The event's register page on the Marzi website, where paid events are booked. */
  bookingUrl: string;
}

export interface MarziEventDetail extends MarziEvent {
  about: string | null;
  endsAt: string | null;
  address: string | null;
  mapsUrl: string | null;
  bookingRef: string | null;
}

export interface MarziEventPage {
  events: MarziEvent[];
  page: number;
  hasNext: boolean;
}

export interface MarziBooking {
  bookingRef: string | null;
  status: string;
}

const IST = 'Asia/Kolkata';
const DAY_MS = 86_400_000;

function parts(iso: string | null, long: boolean) {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  const all = new Intl.DateTimeFormat('en-GB', {
    timeZone: IST,
    weekday: long ? 'long' : 'short',
    day: 'numeric',
    month: long ? 'long' : 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(date);
  const get = (type: string) => all.find((p) => p.type === type)?.value ?? '';
  return {
    weekday: get('weekday'),
    day: get('day'),
    month: get('month'),
    year: get('year'),
    time: `${get('hour')}:${get('minute')} ${get('dayPeriod').toLowerCase()}`,
  };
}

/** The card's date badge: { day: '20', month: 'DEC' }. */
export function dateBadge(startsAt: string | null): { day: string; month: string } | null {
  const p = parts(startsAt, false);
  return p ? { day: p.day, month: p.month.toUpperCase() } : null;
}

/** "Sun 20 Dec · 7:00 pm" */
export function eventWhen(startsAt: string | null): string | null {
  const p = parts(startsAt, false);
  return p ? `${p.weekday} ${p.day} ${p.month} · ${p.time}` : null;
}

/** "Sunday, 20 December 2026 · 7:00 pm" */
export function eventLongDate(startsAt: string | null): string | null {
  const p = parts(startsAt, true);
  return p ? `${p.weekday}, ${p.day} ${p.month} ${p.year} · ${p.time}` : null;
}

/** Days since the epoch, counted in India time: two instants on the same IST day share a number. */
export function istDayNumber(date: Date): number {
  const key = new Intl.DateTimeFormat('en-CA', { timeZone: IST }).format(date); // YYYY-MM-DD
  return Math.round(Date.parse(`${key}T00:00:00Z`) / DAY_MS);
}

/** "Today", "Tomorrow", "In 4 days", "In 2 weeks", "In 3 months"; null once past. */
export function relativeDay(startsAt: string | null, now: Date = new Date()): string | null {
  if (!startsAt) return null;
  const start = new Date(startsAt);
  if (Number.isNaN(start.getTime()) || start.getTime() < now.getTime()) return null;
  const days = istDayNumber(start) - istDayNumber(now);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  if (days < 7) return `In ${days} days`;
  if (days < 14) return 'In 1 week';
  if (days < 60) return `In ${Math.floor(days / 7)} weeks`;
  return `In ${Math.floor(days / 30)} months`;
}

/** The price as the website shows it; null when a tiered event's price is unknown. */
export function priceLabel(
  e: Pick<MarziEvent, 'priceRupees' | 'free' | 'tiered'>,
): { amount: string; note: string | null; from: boolean } | null {
  if (e.free) return { amount: 'Free', note: null, from: false };
  if (e.priceRupees === null) return null;
  return { amount: formatINR(e.priceRupees), note: 'GST included', from: e.tiered };
}

/** The cities the events are in, busiest first — the chips above the list. */
export function cityOptions(events: Pick<MarziEvent, 'city'>[]): string[] {
  const counts = new Map<string, number>();
  for (const e of events) {
    if (e.city) counts.set(e.city, (counts.get(e.city) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .map(([city]) => city);
}

export type BookingAction = 'booked' | 'closed' | 'sold-out' | 'book-in-app' | 'book-on-website';

/**
 * What the booking button offers. A free, single-ticket event books here in
 * one step; anything paid (or tiered) is booked and paid for on the Marzi
 * website.
 */
export function bookingAction(
  e: Pick<MarziEvent, 'booked' | 'startsAt' | 'soldOut' | 'free'>,
  now: Date = new Date(),
): BookingAction {
  if (e.booked) return 'booked';
  if (e.startsAt && Date.parse(e.startsAt) <= now.getTime()) return 'closed';
  if (e.soldOut) return 'sold-out';
  return e.free ? 'book-in-app' : 'book-on-website';
}
