/**
 * How a Marzi event reads on the Marzi tab: its date in India time, its price,
 * the city filter, and what the booking button offers.
 *
 * What would make these fail: an event shown on the wrong day or hour for a
 * phone set to another time zone; a paid event offered a one-tap booking, or a
 * free one sent to the website; "Free" on a tiered event; a past or full
 * event offered a booking; a city chip that matches no event.
 */
import {
  bookingAction,
  cityOptions,
  dateBadge,
  eventLongDate,
  eventWhen,
  priceLabel,
  relativeDay,
  type MarziEvent,
} from '../src/lib/marzi-events';

// 7:00 pm in India on Sunday 20 December 2026.
const STARTS = '2026-12-20T13:30:00.000Z';
const NOW = new Date('2026-12-04T10:00:00.000Z');

const event = (extra: Partial<MarziEvent> = {}): MarziEvent => ({
  id: 'e1',
  title: 'Karaoke Night',
  tagline: null,
  imageUrl: null,
  startsAt: STARTS,
  city: 'Mumbai',
  venue: 'Funkaar',
  priceRupees: 699,
  free: false,
  tiered: false,
  seatsLeft: 20,
  soldOut: false,
  booked: false,
  badge: null,
  eyebrow: null,
  bookingUrl: 'https://marzi.life/events/e1/register',
  ...extra,
});

describe('dates, in India time', () => {
  it('the card badge reads the day and the month', () => {
    expect(dateBadge(STARTS)).toEqual({ day: '20', month: 'DEC' });
  });

  it('the card line reads the weekday, date and time', () => {
    expect(eventWhen(STARTS)).toBe('Sun 20 Dec · 7:00 pm');
  });

  it('the detail line reads in full', () => {
    expect(eventLongDate(STARTS)).toBe('Sunday, 20 December 2026 · 7:00 pm');
  });

  it('an India evening that is still morning in UTC stays on its India day', () => {
    // 1:00 am on 21 Dec in India is 19:30 on 20 Dec in UTC.
    expect(eventWhen('2026-12-20T19:30:00.000Z')).toBe('Mon 21 Dec · 1:00 am');
  });

  it('is nothing, not "Invalid Date", without a time', () => {
    expect(dateBadge(null)).toBeNull();
    expect(eventWhen(null)).toBeNull();
    expect(eventLongDate('soon')).toBeNull();
  });
});

describe('relativeDay', () => {
  it('counts India calendar days', () => {
    expect(relativeDay('2026-12-04T13:30:00.000Z', NOW)).toBe('Today');
    expect(relativeDay('2026-12-05T04:30:00.000Z', NOW)).toBe('Tomorrow');
    expect(relativeDay('2026-12-08T13:30:00.000Z', NOW)).toBe('In 4 days');
    expect(relativeDay(STARTS, NOW)).toBe('In 2 weeks');
  });

  it('says nothing for a past event', () => {
    expect(relativeDay('2026-12-01T13:30:00.000Z', NOW)).toBeNull();
  });
});

describe('priceLabel', () => {
  it('a paid event shows its price with GST included', () => {
    expect(priceLabel(event())).toEqual({ amount: '₹699', note: 'GST included', from: false });
  });

  it('Indian grouping for larger prices', () => {
    expect(priceLabel(event({ priceRupees: 1499 }))?.amount).toBe('₹1,499');
  });

  it('a free event says Free', () => {
    expect(priceLabel(event({ priceRupees: 0, free: true }))).toEqual({
      amount: 'Free',
      note: null,
      from: false,
    });
  });

  it('a tiered event is "from" its lowest ticket, never Free', () => {
    expect(priceLabel(event({ tiered: true, priceRupees: 499 }))).toEqual({
      amount: '₹499',
      note: 'GST included',
      from: true,
    });
    expect(priceLabel(event({ tiered: true, priceRupees: null }))).toBeNull();
  });
});

describe('cityOptions', () => {
  it('offers each city the events are in, busiest first', () => {
    const events = [
      event({ city: 'Bangalore' }),
      event({ city: 'Mumbai' }),
      event({ city: 'Bangalore' }),
      event({ city: null }),
    ];
    expect(cityOptions(events)).toEqual(['Bangalore', 'Mumbai']);
  });
});

describe('bookingAction', () => {
  it('a free event books here; a paid or tiered one on the Marzi website', () => {
    expect(bookingAction(event({ free: true, priceRupees: 0 }), NOW)).toBe('book-in-app');
    expect(bookingAction(event(), NOW)).toBe('book-on-website');
    expect(bookingAction(event({ tiered: true, priceRupees: 0 }), NOW)).toBe('book-on-website');
  });

  it('booked, full and past events offer no booking', () => {
    expect(bookingAction(event({ booked: true }), NOW)).toBe('booked');
    expect(bookingAction(event({ soldOut: true }), NOW)).toBe('sold-out');
    expect(bookingAction(event({ startsAt: '2026-12-04T09:00:00.000Z' }), NOW)).toBe('closed');
  });

  it('a booking outranks "full" — your own seat is still yours', () => {
    expect(bookingAction(event({ booked: true, soldOut: true }), NOW)).toBe('booked');
  });
});
