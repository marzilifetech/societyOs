/**
 * Society events in the admin console: the form, how an event's state reads,
 * and the order they are listed in. The API checks only the form's shape, so
 * the rules that keep an event sensible live here.
 */
import type { StatusTone } from '@marzi/ui-core';

import { fromDateTimeLocalValue, toDateTimeLocalValue } from '@/lib/datetime';

/** The DTO's EventCategory. */
export const EVENT_CATEGORIES = [
  'SOCIAL',
  'CULTURAL',
  'FESTIVAL',
  'SPORTS',
  'EDUCATIONAL',
  'WORKSHOP',
  'RELIGIOUS',
  'MEETING',
  'OTHER',
] as const;

export interface EventForm {
  title: string;
  description: string;
  category: string;
  /** A `datetime-local` value, read as society time. */
  startAt: string;
  venue: string;
  /** Blank: no limit. */
  capacity: string;
}

export const EMPTY_EVENT: EventForm = {
  title: '',
  description: '',
  category: 'OTHER',
  startAt: '',
  venue: '',
  capacity: '',
};

type EventErrors = Partial<Record<keyof EventForm, string>>;

export function eventErrors(
  form: EventForm,
  {
    now = new Date(),
    savedStartAt,
    registered = 0,
  }: {
    now?: Date;
    /** An edit's saved start (form value): it may stay in the past. */
    savedStartAt?: string;
    /** People already holding a place. */
    registered?: number;
  } = {},
): EventErrors {
  const errors: EventErrors = {};
  if (!form.title.trim()) errors.title = 'Give the event a name.';
  if (!form.venue.trim()) errors.venue = 'Say where it is, like Clubhouse.';

  const at = fromDateTimeLocalValue(form.startAt);
  if (!at) errors.startAt = 'Choose a day and time.';
  else if (form.startAt !== savedStartAt && new Date(at).getTime() <= now.getTime()) {
    errors.startAt = 'Choose a time from now on.';
  }

  const places = form.capacity.trim();
  if (places) {
    if (!/^\d+$/.test(places) || Number(places) < 1) {
      errors.capacity = 'A whole number of at least 1, or leave it blank for no limit.';
    } else if (Number(places) < registered) {
      errors.capacity = `${registered} people have registered. Allow at least ${registered} places.`;
    }
  }
  return errors;
}

export function eventPayload(form: EventForm) {
  const places = form.capacity.trim();
  return {
    title: form.title.trim(),
    description: form.description.trim(),
    category: form.category,
    // Society time. `new Date(value)` read it in the browser's zone.
    date: fromDateTimeLocalValue(form.startAt) ?? '',
    venue: form.venue.trim(),
    capacity: places ? Number(places) : null,
  };
}

export function eventFormFrom(e: {
  title: string;
  description: string | null;
  category: string | null;
  date: string;
  venue: string;
  capacity: number | null;
}): EventForm {
  return {
    title: e.title,
    description: e.description ?? '',
    category: e.category ?? 'OTHER',
    startAt: toDateTimeLocalValue(e.date),
    venue: e.venue,
    capacity: e.capacity === null ? '' : String(e.capacity),
  };
}

interface EventLike {
  status: string;
  date: string;
}

/**
 * Nothing sets COMPLETED, so a published event whose time has come reads as
 * having taken place. `past` is true for anything people can no longer attend.
 */
export function eventStatusView(
  event: EventLike,
  now: Date = new Date(),
): { label: string; tone: StatusTone; past: boolean } {
  if (event.status === 'CANCELLED') return { label: 'Cancelled', tone: 'danger', past: true };
  if (event.status === 'DRAFT') return { label: 'Draft', tone: 'neutral', past: false };
  if (event.status === 'COMPLETED' || new Date(event.date).getTime() <= now.getTime()) {
    return { label: 'Took place', tone: 'neutral', past: true };
  }
  return { label: 'Upcoming', tone: 'info', past: false };
}

/** Upcoming first, soonest first; then the rest, latest first. */
export function sortEvents<T extends EventLike>(events: T[], now: Date = new Date()): T[] {
  const time = (e: T) => new Date(e.date).getTime();
  return [...events].sort((a, b) => {
    const aPast = eventStatusView(a, now).past;
    const bPast = eventStatusView(b, now).past;
    if (aPast !== bPast) return aPast ? 1 : -1;
    return aPast ? time(b) - time(a) : time(a) - time(b);
  });
}

export function seatsView(
  registered: number,
  capacity: number | null,
): { label: string; full: boolean; percent: number | null } {
  if (!capacity) return { label: `${registered} registered`, full: false, percent: null };
  const full = registered >= capacity;
  return {
    label: full
      ? `Full: ${registered} of ${capacity} places`
      : `${registered} of ${capacity} places taken`,
    full,
    percent: Math.min(100, Math.round((registered / capacity) * 100)),
  };
}
