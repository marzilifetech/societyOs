import {
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import { type MarziBookingLink, MarziBookingLinkClient } from './marzi-booking-link.client';
import {
  bookingUrlFor,
  type MarziEventDetailView,
  type MarziEventRow,
  type MarziEventView,
  toEventDetailView,
  toEventView,
} from './marzi-event.mapper';
import { MarziApiError, MarziEventsClient } from './marzi-events.client';
import { AuthRedis } from '../auth/redis.client';
import { isTestOtpNumber } from '../auth/test-otp-numbers';

const PAGE_SIZE = 50;

/** Where AuthService parks the resident's Marzi tokens (verify-otp, every refresh). */
const marziAccessKey = (userId: string) => `marzi:access:${userId}`;
const marziRefreshKey = (userId: string) => `marzi:refresh:${userId}`;

const BOOKED_STATUSES = new Set(['CONFIRMED', 'ATTENDED']);

export interface MarziEventPage {
  events: MarziEventView[];
  page: number;
  hasNext: boolean;
}

export interface MarziBookingResult {
  bookingRef: string | null;
  status: string;
}

function isListed(row: MarziEventRow | null | undefined): row is MarziEventRow {
  if (!row?.id) return false;
  if ((row.event_mode ?? 'OFFLINE').toUpperCase() === 'ONLINE') return false;
  // List rows carry no status (the list is published-only); a detail row does.
  return !row.status || row.status.toUpperCase() === 'PUBLISHED';
}

/**
 * Marzi's events for residents: the same events the Marzi website lists, and
 * bookings made as the resident, with the Marzi session our backend already
 * holds for them — residents never sign in to Marzi a second time.
 *
 * Only a free, single-ticket event is booked here. Anything paid (or tiered)
 * is booked and paid for on the Marzi website; this service never takes or
 * starts a payment.
 */
@Injectable()
export class MarziEventsService {
  private readonly websiteUrl: string;

  constructor(
    private readonly client: MarziEventsClient,
    private readonly redis: AuthRedis,
    config: ConfigService,
    private readonly links: MarziBookingLinkClient,
  ) {
    this.websiteUrl = config.get<string>('MARZI_WEBSITE_URL') || 'https://marzi.life';
  }

  async list(userId: string, query: { page?: number; city?: string }): Promise<MarziEventPage> {
    const page = query.page ?? 1;
    const token = await this.redis.get(marziAccessKey(userId));
    const { rows, hasNext } = await this.marzi(() =>
      this.client.listEvents(token, {
        page,
        limit: PAGE_SIZE,
        ...(query.city ? { city: query.city } : {}),
      }),
    );
    return {
      events: rows
        // Unlisted events are reachable by link only, never in the list.
        .filter((row) => isListed(row) && row.is_unlisted !== true)
        .map((row) => toEventView(row, this.websiteUrl)),
      page,
      hasNext,
    };
  }

  async detail(userId: string, id: string): Promise<MarziEventDetailView> {
    const token = await this.redis.get(marziAccessKey(userId));
    const row = await this.marzi(() => this.client.getEvent(token, id));
    if (!isListed(row)) throw this.notFound();
    const bookingRef = row.is_booked === true && token ? await this.bookingRef(token, id) : null;
    return toEventDetailView(row, this.websiteUrl, bookingRef);
  }

  /**
   * A one-time link that signs the resident in on the Marzi website, on this
   * event's register page — so paying for a paid event takes no second phone
   * number and OTP. Marzi's WhatsApp channel mints it for whoever holds the
   * number, so it is only asked for a resident Marzi itself verified by OTP:
   * one with a Marzi session parked (access or refresh token), never a
   * fixed-code test number. The phone is the caller's own, from their token.
   */
  async bookingLink(caller: { sub: string; phone: string }, id: string): Promise<MarziBookingLink> {
    if (isTestOtpNumber(caller.phone)) throw this.linkRefused();
    const [access, refresh] = await Promise.all([
      this.redis.get(marziAccessKey(caller.sub)),
      this.redis.get(marziRefreshKey(caller.sub)),
    ]);
    if (!access && !refresh) throw this.linkRefused();

    try {
      return await this.links.mint(caller.phone, id);
    } catch (err) {
      // The link client's codes are already the ones the app acts on.
      if (err instanceof MarziApiError) {
        throw new HttpException({ code: err.code, message: err.message }, err.status);
      }
      throw err;
    }
  }

  /** Books one seat at a free event as the resident. */
  async book(userId: string, id: string): Promise<MarziBookingResult> {
    const token = await this.redis.get(marziAccessKey(userId));
    if (!token) throw await this.noSession(userId, id);

    const row = await this.marzi(() => this.client.getEvent(token, id));
    if (!isListed(row)) throw this.notFound();
    const view = toEventView(row, this.websiteUrl);

    if (view.booked) throw this.alreadyBooked();
    if (!view.free) throw this.payOnWebsite(view.bookingUrl);
    if (view.soldOut) {
      throw new ConflictException({ code: 'SOLD_OUT', message: 'This event is full.' });
    }
    if (view.startsAt && Date.parse(view.startsAt) <= Date.now()) {
      throw new ConflictException({
        code: 'BOOKING_CLOSED',
        message: 'Booking has closed for this event.',
      });
    }

    try {
      const booking = await this.client.book(token, id);
      return {
        bookingRef: booking.confirmation_number ?? null,
        status: booking.status ?? 'CONFIRMED',
      };
    } catch (err) {
      throw this.bookingRefusal(err, view.bookingUrl);
    }
  }

  /**
   * No parked Marzi token. If the session has a Marzi refresh token, the next
   * /auth/refresh re-parks one, so the app refreshes and retries. If it has
   * none (the App Review number, a session from before Marzi sign-in), no
   * refresh ever will: only the Marzi website can book. The refresh token is
   * only checked for, never used — refreshing here would race /auth/refresh.
   */
  private async noSession(userId: string, id: string): Promise<HttpException> {
    const canReconnect = Boolean(await this.redis.get(marziRefreshKey(userId)));
    if (canReconnect) return this.sessionUnavailable();
    return new ConflictException({
      code: 'BOOK_ON_WEBSITE',
      message: 'Please book this event on the Marzi website.',
      details: { bookingUrl: bookingUrlFor(this.websiteUrl, id) },
    });
  }

  /** The resident's reference for this event, from their Marzi bookings. */
  private async bookingRef(token: string, id: string): Promise<string | null> {
    try {
      const bookings = await this.client.myBookings(token);
      const mine = bookings.find(
        (b) => b.event_id === id && BOOKED_STATUSES.has(String(b.status).toUpperCase()),
      );
      return mine?.confirmation_number ?? null;
    } catch {
      // The reference is a nicety; the event still shows as booked.
      return null;
    }
  }

  /** Marzi's refusal of a booking, as something the resident can act on. */
  private bookingRefusal(err: unknown, bookingUrl: string): Error {
    if (!(err instanceof MarziApiError)) return err as Error;
    if (
      err.status === 409 &&
      (err.code === 'PAYMENT_REQUIRED' || err.code === 'NOT_LEGACY_EVENT')
    ) {
      return this.payOnWebsite(bookingUrl);
    }
    // Marzi answers a second booking with 409 INVALID_REQUEST.
    if (err.status === 409) return this.alreadyBooked();
    if (err.status === 400) {
      return new ConflictException({ code: 'BOOKING_CLOSED', message: err.message });
    }
    if (err.status === 401 || err.status === 403) return this.sessionUnavailable();
    return this.fromMarzi(err);
  }

  /** Runs a Marzi read, translating Marzi's failures into this API's. */
  private async marzi<T>(call: () => Promise<T>): Promise<T> {
    try {
      return await call();
    } catch (err) {
      throw err instanceof MarziApiError ? this.fromMarzi(err) : err;
    }
  }

  private fromMarzi(err: MarziApiError): HttpException {
    if (err.status === 404) return this.notFound();
    if (err.status >= 500) {
      return new ServiceUnavailableException({
        code: err.code === 'MARZI_NOT_CONFIGURED' ? err.code : 'MARZI_UNAVAILABLE',
        message: 'Marzi events are not available right now. Please try again in a moment.',
      });
    }
    return new HttpException({ code: err.code, message: err.message }, err.status);
  }

  private notFound(): NotFoundException {
    return new NotFoundException({
      code: 'MARZI_EVENT_NOT_FOUND',
      message: 'This event is no longer available.',
    });
  }

  private alreadyBooked(): ConflictException {
    return new ConflictException({
      code: 'ALREADY_BOOKED',
      message: "You're already booked for this event.",
    });
  }

  private payOnWebsite(bookingUrl: string): ConflictException {
    return new ConflictException({
      code: 'PAYMENT_ON_WEBSITE',
      message: 'This event is booked and paid for on the Marzi website.',
      details: { bookingUrl },
    });
  }

  private linkRefused(): ForbiddenException {
    return new ForbiddenException({
      code: 'BOOKING_LINK_REFUSED',
      message: 'Please sign in on the Marzi website to book this event.',
    });
  }

  private sessionUnavailable(): ServiceUnavailableException {
    return new ServiceUnavailableException({
      code: 'MARZI_SESSION_UNAVAILABLE',
      message: 'Your Marzi account is not connected right now. Please try again.',
    });
  }
}
