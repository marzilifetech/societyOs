/**
 * The admin canteen: its calendar, the dish form and the pre-order steps.
 * Pure, so the rules are tested without rendering a page.
 */
import type { StatusTone } from '@marzi/ui-core';

import { humanizeEnum } from '@/lib/display';

export const MEAL_TYPES = ['BREAKFAST', 'LUNCH', 'SNACKS', 'DINNER'] as const;
export type MealType = (typeof MEAL_TYPES)[number];

export interface Dish {
  id: string;
  name: string;
  /** A Decimal column, so it arrives as a string such as "45.00". */
  price: number | string;
  calories?: number | null;
  isVeg: boolean;
  allergens: string[];
}

export interface Menu {
  id: string;
  date: string;
  mealType: string;
  dishes: Dish[];
}

// ── Calendar ────────────────────────────────────────────────────────────────
// YYYY-MM-DD arithmetic in UTC, so the browser's zone and DST never move a day.

const asUtc = (day: string) => new Date(`${day}T00:00:00Z`);
const toDay = (d: Date) => d.toISOString().slice(0, 10);

export function shiftDay(day: string, days: number): string {
  const d = asUtc(day);
  d.setUTCDate(d.getUTCDate() + days);
  return toDay(d);
}

/** The Monday of the week `day` falls in. */
export function weekStart(day: string): string {
  const weekday = asUtc(day).getUTCDay(); // 0 = Sunday
  return shiftDay(day, weekday === 0 ? -6 : 1 - weekday);
}

/** Copy-week copies the week before into the week shown. */
export function copyWeekRange(day: string): { sourceWeekStart: string; targetWeekStart: string } {
  const target = weekStart(day);
  return { sourceWeekStart: shiftDay(target, -7), targetWeekStart: target };
}

/**
 * `GET /canteen/menu?date=…` answers with every meal's menu for the day, as a
 * list, whatever `mealType` asks for. Reading it as one menu left the admin
 * looking at an empty menu that residents could see dishes in.
 */
export function pickMenu(res: Menu[] | Menu | null | undefined, mealType: string): Menu | null {
  if (!res) return null;
  const list = Array.isArray(res) ? res : [res];
  return list.find((m) => m?.mealType === mealType) ?? null;
}

// ── The dish form ───────────────────────────────────────────────────────────

export interface DishForm {
  name: string;
  price: string;
  calories: string;
  /** Comma-separated. */
  allergens: string;
  isVeg: boolean;
}

export const EMPTY_DISH: DishForm = {
  name: '',
  price: '',
  calories: '',
  allergens: '',
  isVeg: true,
};

export function dishFormFrom(dish: Omit<Dish, 'id'>): DishForm {
  return {
    name: dish.name,
    price: String(Number(dish.price)),
    calories: dish.calories == null ? '' : String(dish.calories),
    allergens: dish.allergens.join(', '),
    isVeg: dish.isVeg,
  };
}

/**
 * The API takes the dish body without validating it, so this is the only
 * check. A price of 0 is allowed (free water); a blank one is not.
 */
export function dishErrors(form: DishForm): Partial<Record<'name' | 'price' | 'calories', string>> {
  const errors: Partial<Record<'name' | 'price' | 'calories', string>> = {};
  if (!form.name.trim()) errors.name = 'Enter the dish’s name.';
  const price = form.price.trim();
  if (!price) errors.price = 'Enter a price. Use 0 if it is free.';
  else if (!Number.isFinite(Number(price)) || Number(price) < 0)
    errors.price = 'Enter a price of 0 or more, like 45.';
  const calories = form.calories.trim();
  if (calories && !/^\d+$/.test(calories)) errors.calories = 'Enter whole calories, like 320.';
  return errors;
}

export function dishPayload(form: DishForm) {
  const calories = form.calories.trim();
  return {
    name: form.name.trim(),
    price: Number(form.price),
    // Blank clears it; it used to save as 0 kcal.
    calories: calories ? Number(calories) : null,
    allergens: form.allergens
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    isVeg: form.isVeg,
  };
}

// ── Pre-orders ──────────────────────────────────────────────────────────────

const PRE_ORDER_TONE: Record<string, StatusTone> = {
  PENDING: 'info',
  CONFIRMED: 'progress',
  READY: 'success',
  COLLECTED: 'neutral',
  CANCELLED: 'neutral',
};

export function preOrderStatusView(status: string): { label: string; tone: StatusTone } {
  return { label: humanizeEnum(status) || '—', tone: PRE_ORDER_TONE[status] ?? 'neutral' };
}

const NEXT_STEP: Record<string, { status: string; label: string }> = {
  PENDING: { status: 'CONFIRMED', label: 'Confirm' },
  CONFIRMED: { status: 'READY', label: 'Mark ready' },
  READY: { status: 'COLLECTED', label: 'Mark collected' },
};

export function nextPreOrderStep(status: string): { status: string; label: string } | null {
  return NEXT_STEP[status] ?? null;
}

export function orderItemsSummary(
  items: { name: string; quantity: number }[] | null | undefined,
): string {
  if (!Array.isArray(items) || !items.length) return '—';
  return items.map((i) => (i.quantity > 1 ? `${i.name} × ${i.quantity}` : i.name)).join(', ');
}
