'use client';

import { ClipboardList, PartyPopper } from 'lucide-react';
import Link from 'next/link';

import { formatWhen, timeAgo, type StatusTone } from '@marzi/ui-core';
import { Card, EmptyState, Heading, Text, TextLink } from '@marzi/ui-web';

import { useAdminEvents, useRecentActivity } from '@/components/dashboard/queries';
import { cn } from '@/lib/cn';
import { registrationLabel, upcomingEvents } from '@/lib/dashboard';

const ACTIVITY_TONE: Record<string, StatusTone> = {
  VISITOR: 'info',
  SERVICE_REQUEST: 'progress',
  COMPLAINT: 'warning',
  SOS: 'danger',
};

const ACTIVITY_WORD: Record<string, string> = {
  VISITOR: 'Visitor',
  SERVICE_REQUEST: 'Request',
  COMPLAINT: 'Complaint',
  SOS: 'SOS',
};

const DOT: Record<StatusTone, string> = {
  info: 'bg-tone-info-ink',
  progress: 'bg-tone-progress-ink',
  warning: 'bg-tone-warning-ink',
  danger: 'bg-tone-danger-ink',
  success: 'bg-tone-success-ink',
  neutral: 'bg-muted-foreground',
};

const ACTIVITY_SHOWN = 10;

/** The latest things that happened, newest first. */
function RecentActivity() {
  const { data: activity = [] } = useRecentActivity();
  return (
    <Card padding="md">
      <section aria-labelledby="activity-heading" className="flex flex-col gap-4">
        <Heading level={2} id="activity-heading">
          Recent activity
        </Heading>
        {activity.length === 0 ? (
          <EmptyState compact title="Nothing has happened yet" icon={<ClipboardList />} />
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {activity.slice(0, ACTIVITY_SHOWN).map((item) => {
              const tone = ACTIVITY_TONE[item.type] ?? 'neutral';
              return (
                <li key={item.id} className="flex items-start gap-3">
                  <span
                    aria-hidden="true"
                    className={cn('mt-2 size-2 shrink-0 rounded-pill', DOT[tone])}
                  />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <Text as="span" variant="body" numberOfLines={1}>
                      <span className="sr-only">{`${ACTIVITY_WORD[item.type] ?? 'Update'}: `}</span>
                      {item.label}
                    </Text>
                  </div>
                  <Text as="span" variant="caption" tone="muted" className="shrink-0">
                    {timeAgo(item.createdAt)}
                  </Text>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </Card>
  );
}

/** The next three published events. */
function UpcomingEvents() {
  const { data: events = [] } = useAdminEvents();
  const shown = upcomingEvents(events, new Date());
  return (
    <Card padding="md">
      <section aria-labelledby="events-heading" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <Heading level={2} id="events-heading">
            Upcoming events
          </Heading>
          <TextLink asChild chevron className="shrink-0 whitespace-nowrap">
            <Link href="/events">See all</Link>
          </TextLink>
        </div>
        {shown.length === 0 ? (
          <EmptyState compact title="No upcoming events" icon={<PartyPopper />} />
        ) : (
          <ul className="m-0 flex list-none flex-col gap-3 p-0">
            {shown.map((event) => (
              <li
                key={event.id}
                className="flex flex-col gap-1 rounded-control border border-card-border px-4 py-3 sm:flex-row sm:items-start sm:justify-between sm:gap-3"
              >
                <div className="flex min-w-0 flex-col">
                  <Text as="span" variant="bodyStrong" numberOfLines={1}>
                    {event.title}
                  </Text>
                  <Text as="span" variant="caption" tone="muted" numberOfLines={1}>
                    {event.venue}
                  </Text>
                </div>
                <div className="flex shrink-0 flex-col sm:items-end">
                  <Text as="span" variant="caption" className="font-semibold text-primary-ink">
                    {formatWhen(new Date(event.startAt))}
                  </Text>
                  <Text as="span" variant="caption" tone="muted">
                    {registrationLabel(event)}
                  </Text>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </Card>
  );
}

export function ActivityAndEvents() {
  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <RecentActivity />
      <UpcomingEvents />
    </div>
  );
}
