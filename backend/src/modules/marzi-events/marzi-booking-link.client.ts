import { HttpService } from '@nestjs/axios';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { firstValueFrom } from 'rxjs';

import { MarziApiError } from './marzi-events.client';

/** A one-time link that signs the resident in on marzi.life at the event's register page. */
export interface MarziBookingLink {
  url: string;
  expiresAt: string | null;
}

const TIMEOUT_MS = 5_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const INDIAN_MOBILE = /^[6-9]\d{9}$/;

/**
 * Mints Marzi's WhatsApp-channel sign-in link for a resident, so a paid Marzi
 * event opens on the website already signed in.
 *
 * Marzi's channel endpoint trusts its caller to have verified the phone: it
 * signs in whoever holds the number. Callers must only pass a phone that
 * Marzi itself verified by OTP (see MarziEventsService.bookingLink).
 *
 * The returned url is a sign-in credential for ten minutes. It is never
 * logged, and it is only handed back if it points at the Marzi website's
 * sign-in page.
 */
@Injectable()
export class MarziBookingLinkClient {
  private readonly logger = new Logger(MarziBookingLinkClient.name);
  private readonly baseUrl: string;
  private readonly channelKey: string;
  private readonly signInPage: URL;

  constructor(
    private readonly http: HttpService,
    config: ConfigService,
  ) {
    this.baseUrl = (config.get<string>('MARZI_AUTH_BASE_URL') || '').replace(/\/+$/, '');
    this.channelKey = config.get<string>('MARZI_CHANNEL_KEY') || '';
    this.signInPage = new URL(
      '/login/whatsapp',
      config.get<string>('MARZI_WEBSITE_URL') || 'https://marzi.life',
    );
  }

  async mint(phone: string, eventId: string): Promise<MarziBookingLink> {
    if (!UUID.test(eventId)) {
      throw new MarziApiError(400, 'INVALID_EVENT_ID', 'That is not a Marzi event.');
    }
    const marziPhone = toMarziPhone(phone);
    if (!marziPhone) {
      throw new MarziApiError(400, 'INVALID_PHONE', 'This account has no Indian mobile number.');
    }
    if (!this.baseUrl || !this.channelKey) {
      this.logger.error('Booking links need MARZI_AUTH_BASE_URL and MARZI_CHANNEL_KEY');
      throw unavailable();
    }

    let data: { url?: unknown; expires_at?: unknown } | undefined;
    try {
      const res = await firstValueFrom(
        this.http.post(
          `${this.baseUrl}/v1/channels/whatsapp/login-links`,
          { phone: marziPhone, redirect: `/events/${eventId}/register` },
          {
            timeout: TIMEOUT_MS,
            headers: { 'Content-Type': 'application/json', 'x-channel-key': this.channelKey },
          },
        ),
      );
      data = res.data as typeof data;
    } catch (err) {
      throw this.refusal(err);
    }

    const url = typeof data?.url === 'string' ? data.url : '';
    if (!this.isSignInPage(url)) {
      // Do not log the url: it may carry a working sign-in code.
      this.logger.error('Marzi returned a booking link that is not its sign-in page');
      throw unavailable();
    }
    return {
      url,
      expiresAt: typeof data?.expires_at === 'string' ? data.expires_at : null,
    };
  }

  private isSignInPage(url: string): boolean {
    try {
      const parsed = new URL(url);
      return (
        parsed.protocol === 'https:' &&
        parsed.host === this.signInPage.host &&
        parsed.pathname === this.signInPage.pathname
      );
    } catch {
      // Not a URL at all.
      return false;
    }
  }

  /** Marzi's refusals the resident can act on keep their code; everything else is "try later". */
  private refusal(err: unknown): MarziApiError {
    const response = (err as { response?: { status?: number; data?: unknown } })?.response;
    const status = response?.status;
    const body = (response?.data ?? {}) as {
      error_code?: string;
      code?: string;
      error?: { code?: string };
    };
    const code = body.error?.code ?? body.error_code ?? body.code;
    if (status === 429) {
      return new MarziApiError(
        429,
        'TOO_MANY_LINKS',
        'Too many tries. Please wait a few minutes and try again.',
      );
    }
    if (status === 403 && code === 'ACCOUNT_BLOCKED') {
      return new MarziApiError(403, 'ACCOUNT_BLOCKED', 'This Marzi account is blocked.');
    }
    this.logger.warn(
      status
        ? `Marzi refused a booking link with ${status}${code ? ` ${code}` : ''}`
        : `Marzi unreachable for a booking link: ${(err as Error)?.message ?? 'unknown error'}`,
    );
    return unavailable();
  }
}

function unavailable(): MarziApiError {
  return new MarziApiError(
    503,
    'BOOKING_LINK_UNAVAILABLE',
    'Signing you in on the Marzi website is not available right now.',
  );
}

/** "+91 98765 43210", "09876543210", "9876543210" → "919876543210"; anything else → null. */
export function toMarziPhone(phone: string): string | null {
  const digits = (phone ?? '').replace(/\D/g, '');
  let national = digits;
  if (digits.length === 12 && digits.startsWith('91')) national = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith('0')) national = digits.slice(1);
  return INDIAN_MOBILE.test(national) ? `91${national}` : null;
}
