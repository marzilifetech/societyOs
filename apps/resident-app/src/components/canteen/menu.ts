import { formatINR, localDateString } from '@marzi/ui-core';

export const MEALS = [
  { value: 'BREAKFAST', label: 'Breakfast' },
  { value: 'LUNCH', label: 'Lunch' },
  { value: 'SNACKS', label: 'Snacks' },
  { value: 'DINNER', label: 'Dinner' },
] as const;

export type MealType = (typeof MEALS)[number]['value'];

/** A dish as the API sends it: `price` is a Prisma Decimal, so a string. */
export type Dish = {
  id: string;
  name: string;
  price: number | string;
  isVeg: boolean;
  calories?: number | null;
  allergens?: string[] | null;
  imageUrl?: string | null;
};

/** One meal on one day; `date` is a @db.Date, i.e. UTC midnight. */
export type Menu = { id: string; date: string; mealType: string; dishes: Dish[] };

/** The week's menus from today, as `GET /canteen/menu` without a date gives them. */
export const MENU_KEY = ['canteen-menu'] as const;

export const mealLabel = (meal: string) =>
  MEALS.find((m) => m.value === meal)?.label ?? meal.charAt(0) + meal.slice(1).toLowerCase();

export const dishPrice = (dish: Pick<Dish, 'price'>) => formatINR(Number(dish.price));

export const dietLabel = (isVeg: boolean) => (isVeg ? 'Vegetarian' : 'Non-vegetarian');

/** Price, veg or not, calories and allergens: what a row and its label say. */
export function dishSummary(dish: Dish): string {
  return [
    dishPrice(dish),
    dietLabel(dish.isVeg),
    dish.calories ? `${dish.calories} kcal` : null,
    dish.allergens?.length ? `Contains ${dish.allergens.join(', ')}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

/**
 * The meal being served, or next, at `now` on the phone's clock. The canteen
 * publishes no serving times, so these are broad: before 11 is breakfast,
 * before 4 lunch, before 7 snacks, then dinner.
 */
export function currentMeal(now: Date = new Date()): MealType {
  const h = now.getHours();
  if (h < 11) return 'BREAKFAST';
  if (h < 16) return 'LUNCH';
  if (h < 19) return 'SNACKS';
  return 'DINNER';
}

/**
 * Today's menus only. A menu's date is UTC midnight of its day, so its first
 * ten characters are that day whatever the phone's time zone.
 */
export function todaysMenus(menus: Menu[] | undefined, now: Date = new Date()): Menu[] {
  const today = localDateString(now);
  return (menus ?? []).filter((m) => m.date.slice(0, 10) === today);
}

const shortDay = new Intl.DateTimeFormat('en-IN', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** "Today, Lunch" · "Tomorrow, Dinner" · "Wed, 9 Dec, Breakfast". */
export function menuHeading(menu: Pick<Menu, 'date' | 'mealType'>, now: Date = new Date()): string {
  const day = menu.date.slice(0, 10);
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  let when: string;
  if (day === localDateString(now)) when = 'Today';
  else if (day === localDateString(tomorrow)) when = 'Tomorrow';
  else when = shortDay.format(new Date(`${day}T00:00:00Z`));
  return `${when}, ${mealLabel(menu.mealType)}`;
}

const MEAL_ORDER: string[] = MEALS.map((m) => m.value);

/** Menus by day, then breakfast to dinner. */
export const byDayAndMeal = (a: Menu, b: Menu) =>
  a.date.localeCompare(b.date) || MEAL_ORDER.indexOf(a.mealType) - MEAL_ORDER.indexOf(b.mealType);
