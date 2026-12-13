/**
 * Marzi events for residents, through the Marzi session our backend already
 * holds for them (parked at verify-otp and on every refresh as
 * `marzi:access:<userId>`). Residents never sign in to Marzi twice.
 *
 * What would make these fail: a paid or tiered event booked in one tap
 * (payment happens only on the Marzi website); a booking attempted without
 * the resident's own Marzi session; a draft, cancelled or online event shown;
 * Marzi's "already booked" reaching the resident as a generic error; the
 * booking reference missing once they have booked.
 */
import { MarziApiError } from './marzi-events.client';
import { MarziEventsService } from './marzi-events.service';

const EVENT_ID = 'fe455413-8f21-420a-8160-24205d65505e';

const event = (extra: Record<string, unknown> = {}) => ({
  id: EVENT_ID,
  title: 'Coffee Morning',
  event_start_time: '2026-12-20T10:00:00.000Z',
  event_mode: 'OFFLINE',
  status: 'PUBLISHED',
  city_name: 'Bangalore',
  capacity: { available_slots: 12 },
  ticket_price_rupees: 0,
  is_booked: false,
  ...extra,
});

function setup(token: string | null = 'marzi-token', refresh: string | null = 'marzi-refresh') {
  const client = {
    listEvents: jest.fn(),
    getEvent: jest.fn(),
    myBookings: jest.fn(),
    book: jest.fn(),
  };
  const redis = {
    get: jest.fn(async (key: string) => {
      if (key.startsWith('marzi:access:')) return token;
      if (key.startsWith('marzi:refresh:')) return refresh;
      return null;
    }),
  };
  const config = {
    get: (key: string) => (key === 'MARZI_WEBSITE_URL' ? 'https://marzi.life' : undefined),
  };
  const svc = new MarziEventsService(client as any, redis as any, config as any, {} as any);
  return { svc, client, redis };
}

beforeAll(() => {
  jest.useFakeTimers({ now: new Date('2026-12-04T10:00:00.000Z') });
});
afterAll(() => {
  jest.useRealTimers();
});

describe('list', () => {
  it("lists with the resident's own Marzi session, so their bookings show", async () => {
    const { svc, client, redis } = setup();
    client.listEvents.mockResolvedValue({ rows: [event({ is_booked: true })], hasNext: true });

    const out = await svc.list('user-1', { page: 2, city: 'Bangalore' });

    expect(redis.get).toHaveBeenCalledWith('marzi:access:user-1');
    expect(client.listEvents).toHaveBeenCalledWith('marzi-token', {
      page: 2,
      limit: 50,
      city: 'Bangalore',
    });
    expect(out).toMatchObject({ page: 2, hasNext: true });
    expect(out.events).toHaveLength(1);
    expect(out.events[0]).toMatchObject({ id: EVENT_ID, booked: true, free: true });
  });

  it('still lists, from the public feed, when there is no Marzi session', async () => {
    const { svc, client } = setup(null);
    client.listEvents.mockResolvedValue({ rows: [event()], hasNext: false });
    const out = await svc.list('user-1', {});
    expect(client.listEvents).toHaveBeenCalledWith(null, { page: 1, limit: 50 });
    expect(out.events).toHaveLength(1);
  });

  it('leaves out online events, as the Marzi website does', async () => {
    const { svc, client } = setup();
    client.listEvents.mockResolvedValue({
      rows: [event(), event({ id: 'online-1', event_mode: 'ONLINE' })],
      hasNext: false,
    });
    const out = await svc.list('user-1', {});
    expect(out.events.map((e) => e.id)).toEqual([EVENT_ID]);
  });

  it('leaves out unlisted events, as the Marzi website does', async () => {
    const { svc, client } = setup();
    client.listEvents.mockResolvedValue({
      rows: [event(), event({ id: 'hidden-1', is_unlisted: true })],
      hasNext: false,
    });
    const out = await svc.list('user-1', {});
    expect(out.events.map((e) => e.id)).toEqual([EVENT_ID]);
  });

  it('says Marzi is unavailable — not a crash — when Marzi is down', async () => {
    const { svc, client } = setup();
    client.listEvents.mockRejectedValue(new MarziApiError(503, 'MARZI_UNREACHABLE', 'down'));
    await expect(svc.list('user-1', {})).rejects.toMatchObject({
      status: 503,
      response: { code: 'MARZI_UNAVAILABLE' },
    });
  });
});

describe('detail', () => {
  it('shows a published event, with the booking reference when the resident has booked', async () => {
    const { svc, client } = setup();
    client.getEvent.mockResolvedValue(event({ is_booked: true }));
    client.myBookings.mockResolvedValue([
      { event_id: 'other', confirmation_number: 'SCM-9', status: 'CONFIRMED' },
      { event_id: EVENT_ID, confirmation_number: 'SCM-2026-1220-0042', status: 'CONFIRMED' },
    ]);

    const out = await svc.detail('user-1', EVENT_ID);

    expect(client.getEvent).toHaveBeenCalledWith('marzi-token', EVENT_ID);
    expect(out).toMatchObject({ id: EVENT_ID, booked: true, bookingRef: 'SCM-2026-1220-0042' });
  });

  it('a cancelled booking is not a booking reference', async () => {
    const { svc, client } = setup();
    client.getEvent.mockResolvedValue(event({ is_booked: true }));
    client.myBookings.mockResolvedValue([
      { event_id: EVENT_ID, confirmation_number: 'SCM-OLD', status: 'CANCELLED' },
    ]);
    expect((await svc.detail('user-1', EVENT_ID)).bookingRef).toBeNull();
  });

  it('hides events that are not published, or online', async () => {
    const { svc, client } = setup();
    for (const extra of [{ status: 'DRAFT' }, { status: 'CANCELLED' }, { event_mode: 'ONLINE' }]) {
      client.getEvent.mockResolvedValue(event(extra));
      await expect(svc.detail('user-1', EVENT_ID)).rejects.toMatchObject({ status: 404 });
    }
  });

  it("is not found when Marzi doesn't have it", async () => {
    const { svc, client } = setup();
    client.getEvent.mockRejectedValue(new MarziApiError(404, 'EVENT_NOT_FOUND', 'nope'));
    await expect(svc.detail('user-1', EVENT_ID)).rejects.toMatchObject({
      status: 404,
      response: { code: 'MARZI_EVENT_NOT_FOUND' },
    });
  });
});

describe('book', () => {
  it('books a free event in one step, as the resident, and returns the booking reference', async () => {
    const { svc, client } = setup();
    client.getEvent.mockResolvedValue(event());
    client.book.mockResolvedValue({
      confirmation_number: 'SCM-2026-1220-0042',
      status: 'CONFIRMED',
    });

    await expect(svc.book('user-1', EVENT_ID)).resolves.toEqual({
      bookingRef: 'SCM-2026-1220-0042',
      status: 'CONFIRMED',
    });
    expect(client.book).toHaveBeenCalledWith('marzi-token', EVENT_ID);
  });

  it('needs the resident’s own Marzi session — never books without it', async () => {
    // The access token lapsed (24 h) but a refresh can re-park it: the app
    // refreshes the session once and retries.
    const { svc, client } = setup(null, 'marzi-refresh');
    await expect(svc.book('user-1', EVENT_ID)).rejects.toMatchObject({
      status: 503,
      response: { code: 'MARZI_SESSION_UNAVAILABLE' },
    });
    expect(client.book).not.toHaveBeenCalled();
  });

  it('sends a resident who can never have a Marzi session to the website, not "try again"', async () => {
    // No Marzi refresh token (the App Review number, a session from before
    // Marzi sign-in): no refresh can ever produce one.
    const { svc, client, redis } = setup(null, null);
    await expect(svc.book('user-1', EVENT_ID)).rejects.toMatchObject({
      status: 409,
      response: {
        code: 'BOOK_ON_WEBSITE',
        details: {
          bookingUrl: `https://marzi.life/events/${EVENT_ID}/register?utm_source=one_community_app&utm_medium=app`,
        },
      },
    });
    expect(redis.get).toHaveBeenCalledWith('marzi:refresh:user-1');
    expect(client.book).not.toHaveBeenCalled();
  });

  it('never books a paid event — payment happens on the Marzi website', async () => {
    const { svc, client } = setup();
    client.getEvent.mockResolvedValue(event({ ticket_price_rupees: 699 }));
    await expect(svc.book('user-1', EVENT_ID)).rejects.toMatchObject({
      status: 409,
      response: {
        code: 'PAYMENT_ON_WEBSITE',
        details: {
          bookingUrl: `https://marzi.life/events/${EVENT_ID}/register?utm_source=one_community_app&utm_medium=app`,
        },
      },
    });
    expect(client.book).not.toHaveBeenCalled();
  });

  it('never books a tiered event, though its flat price reads 0', async () => {
    const { svc, client } = setup();
    client.getEvent.mockResolvedValue(event({ ticketing_mode: 'PRETIX_TIERED' }));
    await expect(svc.book('user-1', EVENT_ID)).rejects.toMatchObject({
      response: { code: 'PAYMENT_ON_WEBSITE' },
    });
    expect(client.book).not.toHaveBeenCalled();
  });

  it('refuses a full event, an event that has started, and a second booking', async () => {
    const { svc, client } = setup();
    const cases: Array<[Record<string, unknown>, string]> = [
      [{ capacity: { available_slots: 0 } }, 'SOLD_OUT'],
      [{ event_start_time: '2026-12-04T15:00:00.000Z' }, 'BOOKING_CLOSED'],
      [{ is_booked: true }, 'ALREADY_BOOKED'],
    ];
    for (const [extra, code] of cases) {
      client.getEvent.mockResolvedValue(event(extra));
      await expect(svc.book('user-1', EVENT_ID)).rejects.toMatchObject({
        status: 409,
        response: { code },
      });
    }
    expect(client.book).not.toHaveBeenCalled();
  });

  it("turns Marzi's refusals into what the resident can act on", async () => {
    const { svc, client } = setup();
    client.getEvent.mockResolvedValue(event());
    const cases: Array<[MarziApiError, number, string]> = [
      [new MarziApiError(409, 'INVALID_REQUEST', 'Already booked'), 409, 'ALREADY_BOOKED'],
      [new MarziApiError(409, 'PAYMENT_REQUIRED', 'Pay'), 409, 'PAYMENT_ON_WEBSITE'],
      [new MarziApiError(409, 'NOT_LEGACY_EVENT', 'Tiered'), 409, 'PAYMENT_ON_WEBSITE'],
      [new MarziApiError(400, 'INVALID_REQUEST', 'Booking window closed'), 409, 'BOOKING_CLOSED'],
      [new MarziApiError(403, 'MARZI_403', 'Forbidden'), 503, 'MARZI_SESSION_UNAVAILABLE'],
    ];
    for (const [marziError, status, code] of cases) {
      client.book.mockRejectedValueOnce(marziError);
      await expect(svc.book('user-1', EVENT_ID)).rejects.toMatchObject({
        status,
        response: { code },
      });
    }
  });
});

describe('bookingLink', () => {
  const caller = { sub: 'user-1', phone: '+919876543210' };

  function withLinks(
    token: string | null = 'marzi-token',
    refresh: string | null = 'marzi-refresh',
  ) {
    const ctx = setup(token, refresh);
    const links = {
      mint: jest.fn().mockResolvedValue({
        url: 'https://marzi.life/login/whatsapp#code=abc',
        expiresAt: '2026-12-04T10:10:00Z',
      }),
    };
    const config = {
      get: (key: string) => (key === 'MARZI_WEBSITE_URL' ? 'https://marzi.life' : undefined),
    };
    const svc = new MarziEventsService(
      ctx.client as any,
      ctx.redis as any,
      config as any,
      links as any,
    );
    return { ...ctx, svc, links };
  }

  it("mints a link for the caller's own phone, never a phone from the request", async () => {
    const { svc, links } = withLinks();
    const out = await svc.bookingLink(caller, EVENT_ID);
    expect(links.mint).toHaveBeenCalledWith('+919876543210', EVENT_ID);
    expect(out).toEqual({
      url: 'https://marzi.life/login/whatsapp#code=abc',
      expiresAt: '2026-12-04T10:10:00Z',
    });
  });

  it.each(['+919999999001', '+919999999002', '9999999001'])(
    'refuses the test number %s (its OTP is fixed, so Marzi never verified it)',
    async (phone) => {
      const { svc, links } = withLinks();
      await expect(svc.bookingLink({ sub: 'user-1', phone }, EVENT_ID)).rejects.toMatchObject({
        status: 403,
        response: { code: 'BOOKING_LINK_REFUSED' },
      });
      expect(links.mint).not.toHaveBeenCalled();
    },
  );

  it('refuses a resident Marzi has not verified (no Marzi session)', async () => {
    const { svc, links } = withLinks(null, null);
    await expect(svc.bookingLink(caller, EVENT_ID)).rejects.toMatchObject({
      status: 403,
      response: { code: 'BOOKING_LINK_REFUSED' },
    });
    expect(links.mint).not.toHaveBeenCalled();
  });

  it('a lapsed access token is still a verified resident (refresh token parked)', async () => {
    const { svc, links } = withLinks(null, 'marzi-refresh');
    await svc.bookingLink(caller, EVENT_ID);
    expect(links.mint).toHaveBeenCalled();
  });

  it.each([
    [new MarziApiError(429, 'TOO_MANY_LINKS', 'x'), 429, 'TOO_MANY_LINKS'],
    [new MarziApiError(403, 'ACCOUNT_BLOCKED', 'x'), 403, 'ACCOUNT_BLOCKED'],
    [new MarziApiError(503, 'BOOKING_LINK_UNAVAILABLE', 'x'), 503, 'BOOKING_LINK_UNAVAILABLE'],
    [new MarziApiError(400, 'INVALID_EVENT_ID', 'x'), 400, 'INVALID_EVENT_ID'],
  ])('passes Marzi’s %s on as %i %s', async (err, status, code) => {
    const { svc, links } = withLinks();
    links.mint.mockRejectedValue(err);
    await expect(svc.bookingLink(caller, EVENT_ID)).rejects.toMatchObject({
      status,
      response: { code },
    });
  });
});
