/**
 * What residents see of a Marzi event, from the row Marzi's API returns. The
 * row has traps the app must never meet: start times that are India wall-clock
 * labelled as UTC, a tiered event whose flat price is 0 (it is not free),
 * prices and seat counts as strings, badges as strings or objects.
 *
 * What would make these fail: an event shown 5½ hours off; a paid (tiered)
 * event shown as "Free" and offered a one-tap booking; a sold-out event
 * offered a seat; the booking link pointing anywhere but the event's own
 * register page on the Marzi website.
 */
import { istWallClockToInstant, toEventDetailView, toEventView } from './marzi-event.mapper';

const WEBSITE = 'https://marzi.life';

const row = (extra: Record<string, unknown> = {}) => ({
  id: 'fe455413-8f21-420a-8160-24205d65505e',
  title: 'Mumbai Karaoke Night',
  short_description: 'Sing loudly, laugh freely.',
  about_event: 'An evening of music for our 50+ circle.',
  hero_image: 'https://cdn.example/hero.webp',
  event_start_time: '2026-12-20T19:00:00.000Z',
  event_mode: 'OFFLINE',
  venue_name: 'Funkaar, Andheri West',
  city_name: 'Mumbai',
  capacity: { available_slots: 27, availability_percentage: '54.00' },
  ticket_price_rupees: 699,
  amount: 699,
  categories: ['event'],
  is_booked: false,
  ...extra,
});

describe('istWallClockToInstant', () => {
  it('reads "19:00Z" as 7 PM in India — the real instant is 13:30 UTC', () => {
    expect(istWallClockToInstant('2026-12-20T19:00:00.000Z')).toBe('2026-12-20T13:30:00.000Z');
  });

  it('crosses midnight correctly', () => {
    expect(istWallClockToInstant('2026-12-21T02:00:00Z')).toBe('2026-12-20T20:30:00.000Z');
  });

  it('is null for nothing or something unreadable', () => {
    expect(istWallClockToInstant(null)).toBeNull();
    expect(istWallClockToInstant(undefined)).toBeNull();
    expect(istWallClockToInstant('soon')).toBeNull();
  });
});

describe('toEventView', () => {
  it('maps a paid event: price with GST, India start time, venue, seats', () => {
    const v = toEventView(row(), WEBSITE);
    expect(v).toMatchObject({
      id: 'fe455413-8f21-420a-8160-24205d65505e',
      title: 'Mumbai Karaoke Night',
      tagline: 'Sing loudly, laugh freely.',
      imageUrl: 'https://cdn.example/hero.webp',
      startsAt: '2026-12-20T13:30:00.000Z',
      city: 'Mumbai',
      venue: 'Funkaar, Andheri West',
      priceRupees: 699,
      free: false,
      tiered: false,
      seatsLeft: 27,
      soldOut: false,
      booked: false,
    });
  });

  it('a free event is free', () => {
    const v = toEventView(row({ ticket_price_rupees: 0, amount: 0 }), WEBSITE);
    expect(v.free).toBe(true);
    expect(v.priceRupees).toBe(0);
  });

  it('a tiered event with a flat price of 0 is NOT free — it is "from" its lowest tier', () => {
    for (const marker of [
      { is_multitier: true },
      { ticketing_mode: 'PRETIX_TIERED' },
      { multi_tier_price_final: '499' },
    ]) {
      const v = toEventView(row({ ticket_price_rupees: 0, amount: 0, ...marker }), WEBSITE);
      expect(v.free).toBe(false);
      expect(v.tiered).toBe(true);
    }
    const from = toEventView(
      row({ ticket_price_rupees: 0, amount: 0, is_multitier: true, multi_tier_price_final: '499' }),
      WEBSITE,
    );
    expect(from.priceRupees).toBe(499);
  });

  it('prices a tiered event from its tiers, never its legacy flat price (live Marzi rows)', () => {
    // Seen on prod 2026-12-04: "Karaoke Party - Cellarz Lounge" — flat 499, tiers from 699.
    const cellarz = toEventView(
      row({
        ticket_price_rupees: 499,
        amount: 499,
        is_multitier: true,
        multi_tier_price_final: 699,
      }),
      WEBSITE,
    );
    expect(cellarz).toMatchObject({ tiered: true, free: false, priceRupees: 699 });

    // Some rows carry the tier price only as multi_tier_price.
    const older = toEventView(
      row({ ticket_price_rupees: 0, amount: 0, multi_tier_price: 899 }),
      WEBSITE,
    );
    expect(older).toMatchObject({ tiered: true, free: false, priceRupees: 899 });
  });

  it('a tiered event with no tier price shows no price — not ₹0, not Free', () => {
    const v = toEventView(row({ ticket_price_rupees: 0, amount: 0, is_multitier: true }), WEBSITE);
    expect(v).toMatchObject({ tiered: true, free: false, priceRupees: null });
  });

  it('reads prices and seats sent as strings', () => {
    const v = toEventView(
      row({ ticket_price_rupees: '1299', amount: undefined, capacity: { available_slots: '4' } }),
      WEBSITE,
    );
    expect(v.priceRupees).toBe(1299);
    expect(v.seatsLeft).toBe(4);
  });

  it('is sold out with no seats left, or with a SOLD_OUT badge in any shape', () => {
    expect(toEventView(row({ capacity: { available_slots: 0 } }), WEBSITE).soldOut).toBe(true);
    expect(toEventView(row({ capacity: { available_slots: -2 } }), WEBSITE).seatsLeft).toBe(0);
    expect(toEventView(row({ badges: ['SOLD_OUT'] }), WEBSITE).soldOut).toBe(true);
    expect(toEventView(row({ badges: [{ label: 'Sold out' }] }), WEBSITE).soldOut).toBe(true);
  });

  it("names the corner badge and the community eyebrow as Marzi's website does", () => {
    const v = toEventView(row({ badges: ['FILLING_FAST', { type: 'MOST_POPULAR' }] }), WEBSITE);
    expect(v.badge).toBe('Filling fast');
    expect(v.eyebrow).toBe('Most popular');
    expect(toEventView(row(), WEBSITE).badge).toBeNull();
  });

  it('prefers the phone-sized image, and has none rather than a broken one', () => {
    expect(
      toEventView(row({ hero_image_mobile_url: 'https://cdn.example/m.webp' }), WEBSITE).imageUrl,
    ).toBe('https://cdn.example/m.webp');
    expect(
      toEventView(row({ hero_image: null, hero_image_url: null }), WEBSITE).imageUrl,
    ).toBeNull();
  });

  it("knows the resident's own booking", () => {
    expect(toEventView(row({ is_booked: true }), WEBSITE).booked).toBe(true);
  });

  it("books on the event's own register page on the Marzi website", () => {
    const v = toEventView(row(), 'https://marzi.life/');
    expect(v.bookingUrl).toBe(
      'https://marzi.life/events/fe455413-8f21-420a-8160-24205d65505e/register?utm_source=one_community_app&utm_medium=app',
    );
  });
});

describe('toEventDetailView', () => {
  it('adds the full description, the address, the map link and the end time', () => {
    const v = toEventDetailView(
      row({
        event_end_time: '2026-12-20T21:30:00.000Z',
        address_line1: '12 Link Road',
        address_line2: 'Andheri West',
        postal_code: '400053',
        google_maps_url: 'https://maps.google.com/?q=Funkaar',
      }),
      WEBSITE,
      'SCM-2026-1220-0042',
    );
    expect(v).toMatchObject({
      about: 'An evening of music for our 50+ circle.',
      address: '12 Link Road, Andheri West, Mumbai 400053',
      mapsUrl: 'https://maps.google.com/?q=Funkaar',
      endsAt: '2026-12-20T16:00:00.000Z',
      bookingRef: 'SCM-2026-1220-0042',
    });
  });

  it('never repeats the tagline as the description, and leaves out what Marzi did not send', () => {
    const v = toEventDetailView(row({ about_event: null }), WEBSITE, null);
    expect(v.about).toBeNull();
    expect(v.address).toBe('Mumbai');
    expect(v.mapsUrl).toBeNull();
    expect(v.bookingRef).toBeNull();
  });

  it("reads the description from Marzi's HTML as plain paragraphs and bullets (live rows)", () => {
    // Live rows (2026-12-04) all have about_event null; the text is in about_event_html.
    const html =
      '<p>Looking to meet new people over a good cup of coffee?</p>' +
      '<p>Step into a laid-back setting &amp; relax.</p>' +
      "<p><strong>Here's what to expect</strong></p>" +
      '<ul><li><p>Coffee and food are served</p></li><li><p>A warm icebreaker</p></li></ul>' +
      '<p>Bring a friend.<br>See you there!</p>';
    const v = toEventDetailView(row({ about_event: null, about_event_html: html }), WEBSITE, null);
    expect(v.about).toBe(
      [
        'Looking to meet new people over a good cup of coffee?',
        '',
        'Step into a laid-back setting & relax.',
        '',
        "Here's what to expect",
        '• Coffee and food are served',
        '• A warm icebreaker',
        '',
        'Bring a friend.',
        'See you there!',
      ].join('\n'),
    );
  });

  it('decodes entities and drops markup it does not know, never showing tags', () => {
    const v = toEventDetailView(
      row({
        about_event_html:
          '<h3>Note&nbsp;&mdash;</h3><p>Tea &lt;and&gt; &quot;snacks&quot; &#8377;0 &#x2713;</p><script>x</script>',
      }),
      WEBSITE,
      null,
    );
    expect(v.about).toBe('Note —\n\nTea <and> "snacks" ₹0 ✓');
  });
});
