import { formatWhen, timeAgo, type StatusTone } from '@marzi/ui-core';

/**
 * The notifications inbox: day groups, a tone and icon per category, and the
 * optimistic read-state updates. GET /notifications returns rows newest first;
 * `type` carries the registry category key (backend notification-categories.ts),
 * or an event name from older builds.
 */

export type InboxItem = {
  id: string;
  category: string;
  type?: string | null;
  title: string;
  body: string;
  data: Record<string, unknown> | null;
  createdAt: string;
  readAt: string | null;
};

export type InboxPage = { items: InboxItem[]; nextCursor: string | null };
type Pages = { pages: InboxPage[]; pageParams: unknown[] };

export const INBOX_SECTIONS = ['Today', 'Yesterday', 'This week', 'Earlier'] as const;
export type InboxSectionTitle = (typeof INBOX_SECTIONS)[number];
export type InboxSection = { title: InboxSectionTitle; data: InboxItem[] };

const DAY_MS = 86_400_000;

/** Which day group a row falls in, by the phone's own midnight. */
export function inboxSection(iso: string, now: Date = new Date()): InboxSectionTitle {
  const t = new Date(iso).getTime();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (t >= startOfToday) return 'Today';
  if (t >= startOfToday - DAY_MS) return 'Yesterday';
  if (t >= startOfToday - 6 * DAY_MS) return 'This week';
  return 'Earlier';
}

/** Rows grouped by day, groups in reading order, rows kept in the order given. */
export function buildInboxSections(items: InboxItem[], now: Date = new Date()): InboxSection[] {
  const buckets = new Map<InboxSectionTitle, InboxItem[]>();
  items.forEach((item) => {
    const title = inboxSection(item.createdAt, now);
    buckets.set(title, [...(buckets.get(title) ?? []), item]);
  });
  return INBOX_SECTIONS.filter((t) => buckets.has(t)).map((title) => ({
    title,
    data: buckets.get(title) ?? [],
  }));
}

export type InboxVisual = { icon: string; tone: StatusTone };

const DEFAULT_VISUAL: InboxVisual = { icon: 'notifications-outline', tone: 'neutral' };

const VISUALS: Record<string, InboxVisual> = {
  visitors_gate: { icon: 'person-outline', tone: 'progress' },
  visitor_approvals: { icon: 'person-outline', tone: 'progress' },
  deliveries: { icon: 'cube-outline', tone: 'info' },
  daily_help: { icon: 'people-outline', tone: 'info' },
  family_vehicle: { icon: 'car-outline', tone: 'info' },
  complaints: { icon: 'chatbubble-outline', tone: 'info' },
  notices: { icon: 'megaphone-outline', tone: 'neutral' },
  notices_urgent: { icon: 'megaphone-outline', tone: 'warning' },
  community: { icon: 'calendar-outline', tone: 'neutral' },
  payments_dues: { icon: 'card-outline', tone: 'success' },
  emergency_sos: { icon: 'alert-circle-outline', tone: 'danger' },
  staff_tasks: { icon: 'checkbox-outline', tone: 'info' },
  approval_results: { icon: 'checkmark-circle-outline', tone: 'success' },
  account_auth: { icon: 'shield-checkmark-outline', tone: 'neutral' },
};

/** Event names older backend builds logged instead of a category key. */
const LEGACY: Record<string, string> = {
  billing: 'payments_dues',
  payments: 'payments_dues',
  VISITOR_APPROVAL_REQUEST: 'visitors_gate',
  VISITOR_ARRIVAL: 'visitors_gate',
  DELIVERY_APPROVAL_REQUEST: 'deliveries',
  PACKAGE_ARRIVED: 'deliveries',
  NOTICE_PUBLISHED: 'notices',
  COMPLAINT_UPDATED: 'complaints',
  SOS_TRIGGERED: 'emergency_sos',
  SOS: 'emergency_sos',
  EMERGENCY: 'emergency_sos',
};

/** The icon and tone a row shows, from its category key or a legacy event name. */
export function inboxVisual(item: Pick<InboxItem, 'type' | 'category'>): InboxVisual {
  const key = item.type ?? '';
  return VISUALS[key] ?? VISUALS[LEGACY[key] ?? ''] ?? VISUALS[item.category] ?? DEFAULT_VISUAL;
}

/** "10 min ago" within the week; the date and time after that. */
export function inboxTime(iso: string, now: Date = new Date()): string {
  const then = new Date(iso);
  if (Number.isNaN(then.getTime())) return '';
  return now.getTime() - then.getTime() < 7 * DAY_MS ? timeAgo(then, now) : formatWhen(then, now);
}

/**
 * The cached pages with one row (or, with `id` null, every row) marked read.
 * Rows already read keep their original time; untouched pages keep identity.
 */
export function withRead<T extends Pages | undefined>(data: T, id: string | null, at: string): T {
  if (!data) return data;
  return {
    ...data,
    pages: data.pages.map((page) => ({
      ...page,
      items: page.items.map((it) =>
        !it.readAt && (id === null || it.id === id) ? { ...it, readAt: at } : it,
      ),
    })),
  } as T;
}
