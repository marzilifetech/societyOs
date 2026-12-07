/**
 * src/lib/canteen.ts — the admin canteen's calendar, dish form and
 * pre-order steps.
 *
 * What would make these fail: a day shifted in the browser's zone (a day
 * skipped or repeated across a DST edge for an admin abroad); copying a week
 * that is not the one before; a dish saved with a blank or negative price
 * (the API takes the body unvalidated); calories sent as 0 when left blank;
 * the day's whole menu list read as one menu (the "visible in the app, not
 * on the dashboard" report); a collected or cancelled order offered a next
 * step.
 */
import { describe, expect, it } from 'vitest';

import {
  copyWeekRange,
  dishErrors,
  dishFormFrom,
  dishPayload,
  EMPTY_DISH,
  nextPreOrderStep,
  orderItemsSummary,
  pickMenu,
  preOrderStatusView,
  shiftDay,
  weekStart,
} from '@/lib/canteen';

describe('shiftDay', () => {
  it('moves across month and year ends', () => {
    expect(shiftDay('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDay('2026-03-01', -1)).toBe('2026-02-28');
  });
});

describe('weekStart and copyWeekRange', () => {
  it('starts the week on Monday, including from a Sunday', () => {
    expect(weekStart('2026-12-07')).toBe('2026-12-07'); // a Monday
    expect(weekStart('2026-12-10')).toBe('2026-12-07');
    expect(weekStart('2026-12-13')).toBe('2026-12-07'); // a Sunday
  });

  it('copies the week before into the week shown', () => {
    expect(copyWeekRange('2026-12-10')).toEqual({
      sourceWeekStart: '2026-11-30',
      targetWeekStart: '2026-12-07',
    });
  });
});

describe('pickMenu', () => {
  const day = [
    { id: 'b', mealType: 'BREAKFAST', date: '2026-12-07', dishes: [] },
    { id: 'l', mealType: 'LUNCH', date: '2026-12-07', dishes: [] },
  ];

  it('picks the meal shown out of the day’s list', () => {
    expect(pickMenu(day, 'LUNCH')?.id).toBe('l');
    expect(pickMenu(day, 'DINNER')).toBeNull();
  });

  it('takes a single menu or nothing', () => {
    expect(pickMenu(day[0], 'BREAKFAST')?.id).toBe('b');
    expect(pickMenu(null, 'BREAKFAST')).toBeNull();
  });
});

describe('the dish form', () => {
  it('needs a name and a price of zero or more', () => {
    expect(dishErrors(EMPTY_DISH)).toEqual({
      name: expect.any(String),
      price: expect.any(String),
    });
    expect(dishErrors({ ...EMPTY_DISH, name: 'Idli', price: '-5' }).price).toBeDefined();
    expect(dishErrors({ ...EMPTY_DISH, name: 'Water', price: '0' })).toEqual({});
  });

  it('refuses calories that are not a whole number', () => {
    const form = { ...EMPTY_DISH, name: 'Idli', price: '40' };
    expect(dishErrors({ ...form, calories: '12.5' }).calories).toBeDefined();
    expect(dishErrors({ ...form, calories: 'lots' }).calories).toBeDefined();
    expect(dishErrors({ ...form, calories: '' })).toEqual({});
  });

  it('sends numbers, trimmed text and a list of allergens', () => {
    expect(
      dishPayload({
        name: '  Masala dosa ',
        price: '85.50',
        calories: '320',
        allergens: 'nuts, , dairy ',
        isVeg: true,
      }),
    ).toEqual({
      name: 'Masala dosa',
      price: 85.5,
      calories: 320,
      allergens: ['nuts', 'dairy'],
      isVeg: true,
    });
  });

  it('clears calories left blank rather than saving 0', () => {
    expect(dishPayload({ ...EMPTY_DISH, name: 'Tea', price: '10' }).calories).toBeNull();
  });

  it('starts an edit from the dish, price arriving as a decimal string', () => {
    expect(
      dishFormFrom({
        name: 'Upma',
        price: '45.00',
        calories: null,
        allergens: ['gluten'],
        isVeg: true,
      }),
    ).toEqual({ name: 'Upma', price: '45', calories: '', allergens: 'gluten', isVeg: true });
  });
});

describe('pre-orders', () => {
  it('names every status and gives it a tone', () => {
    expect(preOrderStatusView('PENDING')).toEqual({ label: 'Pending', tone: 'info' });
    expect(preOrderStatusView('CONFIRMED').tone).toBe('progress');
    expect(preOrderStatusView('READY').tone).toBe('success');
    expect(preOrderStatusView('COLLECTED').tone).toBe('neutral');
    expect(preOrderStatusView('REFUNDED')).toEqual({ label: 'Refunded', tone: 'neutral' });
  });

  it('offers one next step, and none once an order is done', () => {
    expect(nextPreOrderStep('PENDING')).toEqual({ status: 'CONFIRMED', label: 'Confirm' });
    expect(nextPreOrderStep('CONFIRMED')?.status).toBe('READY');
    expect(nextPreOrderStep('READY')?.status).toBe('COLLECTED');
    expect(nextPreOrderStep('COLLECTED')).toBeNull();
    expect(nextPreOrderStep('CANCELLED')).toBeNull();
  });

  it('summarises the items, with a count only above one', () => {
    expect(
      orderItemsSummary([
        { name: 'Idli', quantity: 2 },
        { name: 'Coffee', quantity: 1 },
      ]),
    ).toBe('Idli × 2, Coffee');
    expect(orderItemsSummary(null)).toBe('—');
  });
});
