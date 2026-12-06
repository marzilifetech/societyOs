/**
 * The Events tab listed every event — past ones first, oldest first — under
 * "Upcoming Events". GET /events returns all published events, date
 * ascending, and nothing retires a past one.
 *
 * What would make these fail: a past event under "Upcoming"; past events
 * oldest-first; an upcoming event out of date order.
 */
import { EVENT_CATEGORIES, eventCategoryMeta, splitEvents } from '../src/lib/events';

const NOW = new Date('2026-12-04T10:00:00.000Z');
const at = (h: number) => new Date(NOW.getTime() + h * 3_600_000).toISOString();

it('splits upcoming from past, with the most recent past event first', () => {
  const events = [
    { id: 'month-ago', eventDate: at(-24 * 30) },
    { id: 'hour-ago', eventDate: at(-1) },
    { id: 'in-an-hour', eventDate: at(1) },
    { id: 'next-week', eventDate: at(24 * 7) },
  ];
  const { upcoming, past } = splitEvents(events, NOW);
  expect(upcoming.map((e) => e.id)).toEqual(['in-an-hour', 'next-week']);
  expect(past.map((e) => e.id)).toEqual(['hour-ago', 'month-ago']);
});

it('an event with no readable date stays in the upcoming list', () => {
  const { upcoming, past } = splitEvents([{ id: 'x', eventDate: 'soon' }], NOW);
  expect(upcoming).toHaveLength(1);
  expect(past).toHaveLength(0);
});

describe('eventCategoryMeta', () => {
  // The pill printed the code ("FESTIVAL"), and four of the nine categories
  // the backend allows had no look of their own.
  it('every category the backend allows has its own look and a word for it', () => {
    expect(EVENT_CATEGORIES).toEqual([
      'SPORTS',
      'CULTURAL',
      'EDUCATIONAL',
      'SOCIAL',
      'RELIGIOUS',
      'MEETING',
      'WORKSHOP',
      'FESTIVAL',
      'OTHER',
    ]);
    const icons = new Set(EVENT_CATEGORIES.map((c) => eventCategoryMeta(c).icon));
    expect(icons.size).toBe(EVENT_CATEGORIES.length);
    expect(eventCategoryMeta('FESTIVAL')).toMatchObject({
      label: 'Festival',
      icon: 'sparkles-outline',
    });
  });

  // The icon's colour comes from a design-system tone, so it follows dark
  // mode and senior contrast; a fixed light-mode surface did neither.
  it('every category names a design-system tone for its icon', () => {
    const tones = ['info', 'progress', 'success', 'warning', 'danger', 'neutral'];
    for (const c of EVENT_CATEGORIES) expect(tones).toContain(eventCategoryMeta(c).tint);
    expect(eventCategoryMeta('SPORTS').tint).toBe('success');
    expect(eventCategoryMeta('YOGA_CAMP').tint).toBe('neutral');
  });

  it('an unknown category looks like OTHER, with its code in words', () => {
    expect(eventCategoryMeta('YOGA_CAMP')).toMatchObject({
      label: 'Yoga camp',
      tone: eventCategoryMeta('OTHER').tone,
      icon: eventCategoryMeta('OTHER').icon,
    });
  });
});
