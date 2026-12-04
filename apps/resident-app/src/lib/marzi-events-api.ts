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
  MARZI_SESSION_UNAVAILABLE:
    "We couldn't reach your Marzi account just now. Please try again in a moment.",
  MARZI_UNAVAILABLE: "Marzi isn't responding right now. Please try again in a moment.",
  MARZI_EVENT_NOT_FOUND: 'This event is no longer available.',
};

/** A booking failure in plain words. */
export function bookingErrorMessage(err: unknown): string {
  const code = errorCode(err);
  if (code && REFUSALS[code]) return REFUSALS[code];
  const message = (err as { message?: unknown } | null)?.message;
  return typeof message === 'string' && message
    ? message
    : 'Something went wrong. Please try again.';
}

export function isAlreadyBooked(err: unknown): boolean {
  return errorCode(err) === 'ALREADY_BOOKED';
}
