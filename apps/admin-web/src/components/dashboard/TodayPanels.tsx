'use client';

import {
  ArrowRight,
  Banknote,
  Cake,
  CalendarDays,
  ClipboardList,
  Clock,
  Pin,
  Siren,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';

import { formatWhen, plural } from '@marzi/ui-core';
import { Card, EmptyState, Heading, Text } from '@marzi/ui-web';

import {
  useAdminEvents,
  useBirthdaysToday,
  useDashboardNotices,
  useDashboardStats,
  usePendingResidents,
} from '@/components/dashboard/queries';
import {
  birthdayLine,
  inboxRows,
  nextEventThisWeek,
  upcomingEvents,
  type InboxKind,
} from '@/lib/dashboard';

const INBOX_ICON: Record<InboxKind, LucideIcon> = {
  sos: Siren,
  bills: Banknote,
  resident: Clock,
  complaints: ClipboardList,
  birthdays: Cake,
};

const TONE_INK = {
  danger: 'text-tone-danger-ink',
  warning: 'text-tone-warning-ink',
  progress: 'text-tone-progress-ink',
  info: 'text-tone-info-ink',
  success: 'text-tone-success-ink',
  neutral: 'text-muted-foreground',
} as const;

const ROW = 'flex min-h-12 items-center gap-3 rounded-control px-2 py-2';

/** The few things that need this admin now, most serious first. */
export function TodaysInbox() {
  const { data: stats } = useDashboardStats();
  const { data: pending = [] } = usePendingResidents();
  const { data: birthdays = [] } = useBirthdaysToday();
  const rows = inboxRows({
    activeSos: stats?.activeAlerts ?? 0,
    overdueBills: stats?.overdueMaintenanceBills ?? 0,
    pendingResidents: pending,
    openComplaints: stats?.pendingComplaints ?? 0,
    birthdaysToday: birthdays.length,
  });

  return (
    <Card padding="md">
      <section aria-labelledby="inbox-heading" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <Heading level={2} id="inbox-heading">
            Needs you today
          </Heading>
          <Text variant="caption" tone="muted">
            The most urgent first.
          </Text>
        </div>
        {rows.length === 0 ? (
          <EmptyState
            compact
            title="Nothing urgent today"
            body="New requests and alerts appear here."
            icon={<ClipboardList />}
          />
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {rows.map((row) => {
              const Icon = INBOX_ICON[row.kind];
              return (
                <li key={row.id} className="border-b border-border last:border-b-0">
                  <Link
                    href={row.href}
                    className={`${ROW} group text-foreground transition-colors hover:bg-band-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`}
                  >
                    <Icon aria-hidden="true" className={`size-5 shrink-0 ${TONE_INK[row.tone]}`} />
                    <Text as="span" variant="body" numberOfLines={1} className="flex-1">
                      {row.label}
                    </Text>
                    <ArrowRight
                      aria-hidden="true"
                      className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-1 motion-reduce:transition-none"
                    />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Card>
  );
}

/** A glance at community life: birthdays, the week's next event, pinned notices. */
export function TodayAtSociety() {
  const { data: birthdays = [] } = useBirthdaysToday();
  const { data: events = [] } = useAdminEvents();
  const { data: notices = [] } = useDashboardNotices();
  const now = new Date();
  const next = nextEventThisWeek(upcomingEvents(events, now, 1)[0], now);
  const pinned = notices.filter((n) => n.isPinned).length;
  const birthday = birthdayLine(birthdays);

  return (
    <Card padding="md">
      <section aria-labelledby="today-at-society" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <Heading level={2} id="today-at-society">
            Today in the society
          </Heading>
          <Text variant="caption" tone="muted">
            Birthdays, this week’s event and pinned notices.
          </Text>
        </div>
        <ul className="m-0 flex list-none flex-col p-0">
          <li className={`${ROW} border-b border-border`}>
            <Cake aria-hidden="true" className="size-5 shrink-0 text-primary-ink" />
            <div className="flex min-w-0 flex-col">
              <Text as="span" variant="bodyStrong">
                {birthday.title}
              </Text>
              {birthday.names ? (
                <Text as="span" variant="caption" tone="muted" numberOfLines={1}>
                  {birthday.names}
                </Text>
              ) : null}
            </div>
          </li>
          <li className="border-b border-border">
            {next ? (
              <Link
                href="/events"
                className={`${ROW} text-foreground transition-colors hover:bg-band-subtle`}
              >
                <CalendarDays aria-hidden="true" className="size-5 shrink-0 text-primary-ink" />
                <div className="flex min-w-0 flex-col">
                  <Text as="span" variant="bodyStrong" numberOfLines={1}>
                    {next.title}
                  </Text>
                  <Text as="span" variant="caption" tone="muted" numberOfLines={1}>
                    {formatWhen(new Date(next.startAt))} · {next.venue}
                  </Text>
                </div>
              </Link>
            ) : (
              <div className={ROW}>
                <CalendarDays
                  aria-hidden="true"
                  className="size-5 shrink-0 text-muted-foreground"
                />
                <Text as="span" variant="bodyStrong">
                  No events in the next 7 days
                </Text>
              </div>
            )}
          </li>
          <li>
            <Link
              href="/notices"
              className={`${ROW} text-foreground transition-colors hover:bg-band-subtle`}
            >
              <Pin aria-hidden="true" className="size-5 shrink-0 text-primary-ink" />
              <div className="flex min-w-0 flex-col">
                <Text as="span" variant="bodyStrong">
                  {pinned === 0 ? 'No pinned notices' : plural(pinned, 'pinned notice')}
                </Text>
                <Text as="span" variant="caption" tone="muted">
                  Open the noticeboard
                </Text>
              </div>
            </Link>
          </li>
        </ul>
      </section>
    </Card>
  );
}
