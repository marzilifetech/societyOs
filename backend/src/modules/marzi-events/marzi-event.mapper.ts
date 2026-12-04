import { htmlToText } from './html-text';

/**
 * Marzi's event rows → what the resident app shows. All of Marzi's quirks are
 * absorbed here, once, so the app never meets them:
 *
 *  - Start/end times are India wall-clock labelled as UTC ("19:00Z" means
 *    7 PM in India). They are converted to the real instant, so the app
 *    formats them like any other time.
 *  - A tiered event has a flat price of 0. It is not free; its price is
 *    "from" the lowest tier.
 *  - Prices, seat counts and coordinates can arrive as strings.
 *  - Badges arrive as strings or as objects.
 */

/** The fields of a Marzi event row (list or detail) that the app uses. */
export interface MarziEventRow {
  id: string;
  title?: string | null;
  short_description?: string | null;
  about_event?: string | null;
  about_event_html?: string | null;
  hero_image?: string | null;
  hero_image_url?: string | null;
  hero_image_mobile_url?: string | null;
  event_start_time?: string | null;
  event_end_time?: string | null;
  event_mode?: string | null;
  venue_name?: string | null;
  address_line1?: string | null;
  address_line2?: string | null;
  city_name?: string | null;
  postal_code?: string | null;
  google_maps_url?: string | null;
  capacity?: { available_slots?: number | string | null } | null;
  ticket_price_rupees?: number | string | null;
  amount?: number | string | null;
  is_multitier?: boolean | null;
  ticketing_mode?: string | null;
  multi_tier_price_final?: number | string | null;
  multi_tier_price?: number | string | null;
  badges?: Array<string | Record<string, unknown> | null> | null;
  status?: string | null;
  is_booked?: boolean | null;
  is_unlisted?: boolean | null;
}

/** One event on the Marzi tab. */
export interface MarziEventView {
  id: string;
  title: string;
  tagline: string | null;
  imageUrl: string | null;
  /** The real instant (UTC ISO). Null when Marzi sent none. */
  startsAt: string | null;
  city: string | null;
  venue: string | null;
  /** GST included. For a tiered event, the lowest tier ("from"); null if unknown. */
  priceRupees: number | null;
  free: boolean;
  /** Several ticket types: always booked (and paid) on the website. */
  tiered: boolean;
  seatsLeft: number | null;
  soldOut: boolean;
  booked: boolean;
  /** The corner badge, in words ("Filling fast"); null for none. */
  badge: string | null;
  /** The community line above the title ("Most popular"); null for none. */
  eyebrow: string | null;
  /** Where a paid booking happens: the event's register page on the website. */
  bookingUrl: string;
}

export interface MarziEventDetailView extends MarziEventView {
  about: string | null;
  endsAt: string | null;
  address: string | null;
  mapsUrl: string | null;
  /** The resident's booking reference, when they have booked. */
  bookingRef: string | null;
}

const IST_OFFSET_MS = 330 * 60_000;

/** Marzi's "19:00Z" (7 PM in India) → the real instant, 13:30Z. */
export function istWallClockToInstant(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) return null;
  return new Date(ms - IST_OFFSET_MS).toISOString();
}

function text(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed || null;
}

function num(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : null;
}

const CORNER_BADGES: Record<string, string> = {
  SOLD_OUT: 'Sold out',
  FILLING_FAST: 'Filling fast',
  CLOSING_SOON: 'Closing soon',
  LIMITED_SPOTS: 'Limited spots',
  BESTSELLER: 'Bestseller',
  MOST_LOVED: 'Most loved',
  FIRST_TIMERS: 'First timers',
  EARLY_BIRD: 'Early bird',
};

const COMMUNITY_BADGES: Record<string, string> = {
  MOST_POPULAR: 'Most popular',
  BEST_SELLER: 'Best seller',
  TRENDING_THIS_WEEK: 'Trending this week',
  HIGH_SOCIAL_INTERACTION: 'Very social',
  LOVED_BY_REGULARS: 'Loved by regulars',
  GREAT_FOR_FIRST_TIMERS: 'Great for first timers',
  COMMUNITY_FAVOURITE: 'Community favourite',
};

/** Each badge as an UPPER_SNAKE key, whatever shape Marzi sent it in. */
function badgeKeys(badges: MarziEventRow['badges']): string[] {
  if (!Array.isArray(badges)) return [];
  return badges
    .map((entry) => {
      if (typeof entry === 'string') return entry;
      if (!entry || typeof entry !== 'object') return '';
      const e = entry as Record<string, unknown>;
      return String(e.label ?? e.text ?? e.name ?? e.title ?? e.type ?? e.value ?? '');
    })
    .map((value) =>
      value
        .trim()
        .toUpperCase()
        .replace(/[\s-]+/g, '_'),
    )
    .filter(Boolean);
}

/** The "from" price of a tiered event, GST included; null if Marzi sent none. */
function tierPrice(row: MarziEventRow): number | null {
  const from = num(row.multi_tier_price_final) ?? num(row.multi_tier_price);
  return from !== null && from > 0 ? from : null;
}

/**
 * Several ticket types, as Marzi's website decides it: the flag, the ticketing
 * mode, or a tier price — which alone proves it (some rows carry no flag).
 */
function isTiered(row: MarziEventRow): boolean {
  return (
    row.is_multitier === true || row.ticketing_mode === 'PRETIX_TIERED' || tierPrice(row) !== null
  );
}

/** The event's register page on the Marzi website, where paid events are booked. */
export function bookingUrlFor(websiteUrl: string, id: string): string {
  const base = websiteUrl.replace(/\/+$/, '');
  return `${base}/events/${encodeURIComponent(id)}/register?utm_source=one_community_app&utm_medium=app`;
}

export function toEventView(row: MarziEventRow, websiteUrl: string): MarziEventView {
  const tiered = isTiered(row);
  const flatPrice = num(row.ticket_price_rupees) ?? num(row.amount);
  // A tiered event's flat price is a legacy figure nobody pays.
  const priceRupees = tiered ? tierPrice(row) : (flatPrice ?? 0);
  const slots = num(row.capacity?.available_slots);
  const seatsLeft = slots === null ? null : Math.max(0, Math.floor(slots));
  const keys = badgeKeys(row.badges);
  const corner = keys.find((k) => CORNER_BADGES[k]);
  const community = keys.find((k) => COMMUNITY_BADGES[k]);

  return {
    id: row.id,
    title: text(row.title) ?? 'Marzi event',
    tagline: text(row.short_description),
    imageUrl: text(row.hero_image_mobile_url) ?? text(row.hero_image_url) ?? text(row.hero_image),
    startsAt: istWallClockToInstant(row.event_start_time),
    city: text(row.city_name),
    venue: text(row.venue_name),
    priceRupees,
    free: !tiered && priceRupees === 0,
    tiered,
    seatsLeft,
    soldOut: seatsLeft === 0 || keys.includes('SOLD_OUT'),
    booked: row.is_booked === true,
    badge: corner ? CORNER_BADGES[corner] : null,
    eyebrow: community ? COMMUNITY_BADGES[community] : null,
    bookingUrl: bookingUrlFor(websiteUrl, row.id),
  };
}

/**
 * The description: Marzi's HTML as plain text, else its plain field. Never
 * the short description — the screen already shows it as the tagline.
 */
function describe(row: MarziEventRow): string | null {
  const about = htmlToText(row.about_event_html) ?? text(row.about_event);
  return about && about !== text(row.short_description) ? about : null;
}

export function toEventDetailView(
  row: MarziEventRow,
  websiteUrl: string,
  bookingRef: string | null,
): MarziEventDetailView {
  const city = text(row.city_name);
  const cityLine = [city, text(row.postal_code)].filter(Boolean).join(' ');
  const address = [text(row.address_line1), text(row.address_line2), cityLine || null]
    .filter(Boolean)
    .join(', ');
  return {
    ...toEventView(row, websiteUrl),
    about: describe(row),
    endsAt: istWallClockToInstant(row.event_end_time),
    address: address || null,
    mapsUrl: text(row.google_maps_url),
    bookingRef,
  };
}
