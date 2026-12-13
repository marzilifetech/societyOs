/**
 * Calls behind the Marzi tab. Our API reads and books Marzi events as the
 * resident, with the Marzi session the backend keeps for them — the resident
 * never signs in to Marzi separately.
 */
import { api } from './api';
import type { MarziBooking, MarziEventDetail, MarziEventPage } from './marzi-events';

export function fetchMarziEvents(page: number): Promise<MarziEventPage> {
  return api.get<MarziEventPage>(`/marzi-events?page=${page}`);
}

export function fetchMarziEvent(id: string): Promise<MarziEventDetail> {
  return api.get<MarziEventDetail>(`/marzi-events/${encodeURIComponent(id)}`);
}

/** A one-time link that opens the event's register page on marzi.life, signed in. */
export interface MarziBookingLink {
  url: string;
  expiresAt: string | null;
}

/**
 * Asks the backend for a signed link to a paid event's register page, so the
 * resident pays on the Marzi website without typing their number and an OTP
 * again. The link is a sign-in credential for ten minutes: open it, never
 * store or log it.
 */
export function getBookingLink(id: string): Promise<MarziBookingLink> {
  return api.post<MarziBookingLink>(`/marzi-events/${encodeURIComponent(id)}/booking-link`);
}

function errorCode(err: unknown): string | undefined {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : undefined;
}

/**
 * Books one seat at a free Marzi event. The backend re-parks the resident's
 * Marzi session on every refresh, so when it reports the session missing
 * (it lapses after a day), the app refreshes once and retries — the resident
 * sees a booking, not an error.
 */
export async function bookMarziEvent(id: string): Promise<MarziBooking> {
  const path = `/marzi-events/${encodeURIComponent(id)}/bookings`;
  try {
    return await api.post<MarziBooking>(path);
  } catch (err) {
    if (errorCode(err) !== 'MARZI_SESSION_UNAVAILABLE') throw err;
    const renewed = await api.refreshSession();
    if (!renewed) throw err;
    return api.post<MarziBooking>(path);
  }
}

const REFUSALS: Record<string, string> = {
  ALREADY_BOOKED: "You're already booked for this event.",
  SOLD_OUT: 'This event just filled up.',
  BOOKING_CLOSED: 'Booking has closed for this event.',
  PAYMENT_ON_WEBSITE: 'This event is booked and paid for on the Marzi website.',
  BOOK_ON_WEBSITE: 'Please book this event on the Marzi website.',
  MARZI_SESSION_UNAVAILABLE:
    "We couldn't reach your Marzi account just now. You can book on the Marzi website instead.",
  MARZI_UNAVAILABLE: "Marzi isn't responding right now. Please try again in a moment.",
  MARZI_EVENT_NOT_FOUND: 'This event is no longer available.',
};

/** Refusals that mean the event changed: show it again, fresh. */
const REFETCH_ON = new Set(['ALREADY_BOOKED', 'SOLD_OUT', 'BOOKING_CLOSED', 'PAYMENT_ON_WEBSITE']);

/** Refusals the Marzi website can still get past — offer it. */
const WEBSITE_ON = new Set([
  'PAYMENT_ON_WEBSITE',
  'BOOK_ON_WEBSITE',
  'MARZI_SESSION_UNAVAILABLE',
  'MARZI_UNAVAILABLE',
]);

export interface BookingProblem {
  /** What to tell the resident, in plain words. */
  message: string;
  /** Whether the event should be fetched again (it changed under them). */
  refetch: boolean;
  /** Whether to offer booking on the Marzi website instead. */
  offerWebsite: boolean;
  /** The register page the server named, if it named one. */
  websiteUrl: string | null;
}

/** A booking failure: what to say, and what the resident can do next. */
export function bookingProblem(err: unknown): BookingProblem {
  const code = errorCode(err);
  const url = (err as { body?: { error?: { details?: { bookingUrl?: unknown } } } } | null)?.body
    ?.error?.details?.bookingUrl;
  const message = (err as { message?: unknown } | null)?.message;
  return {
    message:
      (code && REFUSALS[code]) ||
      (typeof message === 'string' && message
        ? message
        : 'Something went wrong. Please try again.'),
    refetch: Boolean(code && REFETCH_ON.has(code)),
    offerWebsite: Boolean(code && WEBSITE_ON.has(code)),
    websiteUrl: typeof url === 'string' && url.startsWith('https://') ? url : null,
  };
}
