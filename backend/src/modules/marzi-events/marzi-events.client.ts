import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

import type { MarziEventRow } from './marzi-event.mapper';

/** A refusal or failure from Marzi, with Marzi's own code kept. */
export class MarziApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'MarziApiError';
  }
}

export interface MarziBookingRow {
  event_id?: string | null;
  confirmation_number?: string | null;
  status?: string | null;
}

type ListQuery = { page: number; limit: number; city?: string };

const TIMEOUT_MS = 10_000;

/**
 * The HTTP edge to Marzi's events API — the one the Marzi website and the
 * Marzi app use. It lives behind the same base URL as Marzi auth
 * (MARZI_AUTH_BASE_URL), which is also what minted the resident's parked
 * Marzi token, so the token is always accepted by the host it is sent to.
 *
 * It takes the token (or null) from its caller and never refreshes one: Marzi
 * rotates refresh tokens, and a second refresher would race /auth/refresh.
 */
@Injectable()
export class MarziEventsClient {
  private readonly logger = new Logger(MarziEventsClient.name);
  private readonly baseUrl: string;

  constructor(
    private readonly http: HttpService,
    config: ConfigService,
  ) {
    this.baseUrl = (config.get<string>('MARZI_AUTH_BASE_URL') || '').replace(/\/+$/, '');
  }

  /**
   * Upcoming in-person events. With a token, Marzi adds the resident's own
   * booking state; a refused token falls back to the public list.
   */
  async listEvents(
    token: string | null,
    query: ListQuery,
  ): Promise<{ rows: MarziEventRow[]; hasNext: boolean }> {
    const params = new URLSearchParams({
      filter_mode: 'OFFLINE',
      limit: String(query.limit),
      page: String(query.page),
    });
    if (query.city) params.set('city', query.city);
    const qs = params.toString();

    const body = await this.withTokenFallback(token, (t) =>
      this.get(t ? `/v1/events?${qs}` : `/v1/public/events?${qs}`, t),
    );
    const envelope = (body ?? {}) as {
      events?: MarziEventRow[];
      data?: { results?: MarziEventRow[] };
      pagination?: { has_next?: boolean };
    };
    return {
      rows: envelope.events ?? envelope.data?.results ?? [],
      hasNext: envelope.pagination?.has_next === true,
    };
  }

  /** One event — the bare row. Marzi does not filter it by status. */
  async getEvent(token: string | null, id: string): Promise<MarziEventRow> {
    const body = await this.withTokenFallback(token, (t) =>
      this.get(`/v1/events/${encodeURIComponent(id)}`, t),
    );
    return body as MarziEventRow;
  }

  async myBookings(token: string): Promise<MarziBookingRow[]> {
    const body = (await this.get('/v1/users/me/bookings', token)) as {
      bookings?: MarziBookingRow[];
    } | null;
    return Array.isArray(body?.bookings) ? body.bookings : [];
  }

  /** Books one seat at a free event, as an app booking. */
  async book(token: string, id: string): Promise<MarziBookingRow> {
    const body = (await this.post(
      `/v1/events/${encodeURIComponent(id)}/bookings`,
      { seats_booked: 1, source: 'APP' },
      token,
    )) as (MarziBookingRow & { data?: MarziBookingRow }) | null;
    return body?.data ?? body ?? {};
  }

  /** Runs a call with the token; if Marzi refuses the token, once more without it. */
  private async withTokenFallback(
    token: string | null,
    call: (token: string | null) => Promise<unknown>,
  ): Promise<unknown> {
    try {
      return await call(token);
    } catch (err) {
      const refused = err instanceof MarziApiError && (err.status === 401 || err.status === 403);
      if (token && refused) return call(null);
      throw err;
    }
  }

  private headers(token: string | null): Record<string, string> {
    return token
      ? { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }
      : { 'Content-Type': 'application/json' };
  }

  private async get(path: string, token: string | null): Promise<unknown> {
    this.assertConfigured();
    try {
      const res = await firstValueFrom(
        this.http.get(`${this.baseUrl}${path}`, {
          timeout: TIMEOUT_MS,
          headers: this.headers(token),
        }),
      );
      return res.data;
    } catch (err) {
      throw this.toError(err, path);
    }
  }

  private async post(path: string, body: unknown, token: string): Promise<unknown> {
    this.assertConfigured();
    try {
      const res = await firstValueFrom(
        this.http.post(`${this.baseUrl}${path}`, body, {
          timeout: TIMEOUT_MS,
          headers: this.headers(token),
        }),
      );
      return res.data;
    } catch (err) {
      throw this.toError(err, path);
    }
  }

  private assertConfigured(): void {
    if (!this.baseUrl) {
      this.logger.error('Marzi events called but MARZI_AUTH_BASE_URL is not set');
      throw new MarziApiError(503, 'MARZI_NOT_CONFIGURED', 'Marzi events are not set up.');
    }
  }

  /** Marzi answers {error_code, message} (events) or {error: {code, message}} (the rest). */
  private toError(err: unknown, path: string): MarziApiError {
    const response = (err as { response?: { status?: number; data?: unknown } })?.response;
    if (!response?.status) {
      this.logger.warn(`Marzi unreachable on ${path}: ${(err as Error)?.message ?? err}`);
      return new MarziApiError(503, 'MARZI_UNREACHABLE', 'Marzi is not responding right now.');
    }
    const data = (response.data ?? {}) as {
      error_code?: string;
      code?: string;
      message?: string;
      error?: { code?: string; message?: string };
    };
    const code = data.error_code ?? data.error?.code ?? data.code ?? `MARZI_${response.status}`;
    const message = data.message ?? data.error?.message ?? 'Marzi could not do that.';
    return new MarziApiError(response.status, code, message);
  }
}
