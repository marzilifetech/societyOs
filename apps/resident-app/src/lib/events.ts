import { palette, tones } from '@marzi/tokens/native';
import type { StatusTone } from '@marzi/ui-core';

/** A society event as GET /events returns it (backend event.service.ts presentEvent). */
export type SocietyEvent = {
  id: string;
  title: string;
  description?: string | null;
  category: string;
  /** The real instant it starts; format it in India time (eventWhen). */
  eventDate: string;
  eventTime?: string | null;
  venue?: string | null;
  capacity?: number | null;
  /** Confirmed places only; the waitlist is not counted. */
  registrationCount?: number;
  myRegistration?: { status: 'REGISTERED' | 'WAITLISTED' } | null;
};

/**
 * Society events, split for the Events tab. GET /events returns every
 * published event, date ascending, and nothing retires a past one, so the
 * tab listed past events first under "Upcoming Events".
 */
export function splitEvents<T extends { eventDate: string }>(
  events: T[],
  now: Date = new Date(),
): { upcoming: T[]; past: T[] } {
  const upcoming: T[] = [];
  const past: T[] = [];
  for (const e of events) {
    // The screen's own isPast test; an unreadable date stays with upcoming.
    if (new Date(e.eventDate) < now) past.push(e);
    else upcoming.push(e);
  }
  // Upcoming keep the server's order (soonest first); the latest past first.
  return { upcoming, past: past.reverse() };
}

/** Every category the backend accepts (event.dto.ts EventCategory). */
export const EVENT_CATEGORIES = [
  'SPORTS',
  'CULTURAL',
  'EDUCATIONAL',
  'SOCIAL',
  'RELIGIOUS',
  'MEETING',
  'WORKSHOP',
  'FESTIVAL',
  'OTHER',
] as const;

export type EventTone = 'active' | 'resolved' | 'cancelled' | 'pending' | 'neutral';

/**
 * `tint` is the design-system tone behind the category icon: read it through
 * `useDesignSystem().tones[tint]` so it follows dark mode and senior contrast.
 * `iconBg` is the same colour fixed to the light palette, for unmigrated screens.
 */
type CategoryLook = { tone: EventTone; icon: string; iconBg: string; tint: StatusTone };

// Soft surfaces behind the category icon, from the design system's tones.
const CRIMSON = tones.danger.surface;
const GREEN = tones.success.surface;
const AMBER = tones.progress.surface;
const INFO = tones.info.surface;
const INK = palette.muted;

const LOOKS: Record<(typeof EVENT_CATEGORIES)[number], CategoryLook> = {
  SPORTS: { tone: 'resolved', icon: 'football-outline', iconBg: GREEN, tint: 'success' },
  CULTURAL: { tone: 'cancelled', icon: 'color-palette-outline', iconBg: CRIMSON, tint: 'danger' },
  EDUCATIONAL: { tone: 'neutral', icon: 'school-outline', iconBg: INFO, tint: 'info' },
  SOCIAL: { tone: 'pending', icon: 'people-circle-outline', iconBg: AMBER, tint: 'progress' },
  RELIGIOUS: { tone: 'neutral', icon: 'flower-outline', iconBg: AMBER, tint: 'progress' },
  MEETING: { tone: 'neutral', icon: 'people-outline', iconBg: INFO, tint: 'info' },
  WORKSHOP: { tone: 'active', icon: 'construct-outline', iconBg: AMBER, tint: 'progress' },
  FESTIVAL: { tone: 'pending', icon: 'sparkles-outline', iconBg: CRIMSON, tint: 'danger' },
  OTHER: { tone: 'neutral', icon: 'calendar-outline', iconBg: INK, tint: 'neutral' },
};

/**
 * An event category's look and its word. The pill printed the code
 * ("FESTIVAL") and four of the nine categories had no look of their own.
 * An unknown category looks like OTHER, with its code in words.
 */
export function eventCategoryMeta(
  raw: string | null | undefined,
): CategoryLook & { label: string } {
  const code = String(raw ?? 'OTHER').toUpperCase();
  const look = LOOKS[code as keyof typeof LOOKS] ?? LOOKS.OTHER;
  const words = code.toLowerCase().replace(/_/g, ' ').trim();
  return { ...look, label: words.charAt(0).toUpperCase() + words.slice(1) };
}
