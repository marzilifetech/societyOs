'use client';

import { useQuery } from '@tanstack/react-query';
import { ChevronDown } from 'lucide-react';

import { Banner, Card, Heading, Skeleton, Text } from '@marzi/ui-web';

import { api } from '@/lib/api';
import {
  deliveryFacts,
  summariseNotificationHealth,
  type NotificationHealth,
} from '@/lib/notification-health';
import { PERMISSIONS } from '@/lib/permissions';
import { Can } from '@/lib/useAccess';

function CountList({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: { label: string; count: number }[];
  empty: string;
}) {
  return (
    <div>
      <Text variant="label" tone="muted">
        {title}
      </Text>
      {rows.length === 0 ? (
        <Text variant="body" tone="muted" className="mt-1">
          {empty}
        </Text>
      ) : (
        <dl className="mt-1 space-y-1">
          {rows.map((row) => (
            <div key={row.label} className="flex items-baseline justify-between gap-3">
              <dt>
                <Text variant="body">{row.label}</Text>
              </dt>
              <dd>
                <Text variant="numeric">{row.count.toLocaleString('en-IN')}</Text>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}

function HealthBody() {
  const { data, isLoading, isError } = useQuery({
    queryKey: ['admin-notification-health'],
    queryFn: () => api.get<NotificationHealth>('/admin/notifications/health'),
    staleTime: 60_000,
  });

  if (isLoading) return <Skeleton className="h-16 w-full" />;
  if (isError || !data) {
    return (
      <Text variant="body" tone="muted">
        Delivery details are unavailable right now. Notices still reach everyone&apos;s inbox.
      </Text>
    );
  }

  const s = summariseNotificationHealth(data);
  return (
    <div className="flex flex-col gap-3">
      {s.warnings.map((w) => (
        <Banner key={w} tone="warning" title={w} announce={false} className="p-3" />
      ))}
      <ul className="m-0 flex list-none flex-wrap gap-x-2 gap-y-1 p-0">
        {deliveryFacts(s).map((fact, i) => (
          <li key={fact} className="flex items-center gap-2">
            {i > 0 ? (
              <span aria-hidden="true" className="text-muted-foreground">
                ·
              </span>
            ) : null}
            <Text variant="body">{fact}</Text>
          </li>
        ))}
      </ul>
      {/* The lists are for when something looks wrong: folded by default, so
          the notices themselves are what an admin sees first. */}
      <details className="group">
        <summary className="inline-flex min-h-12 cursor-pointer list-none items-center gap-1 rounded-control font-semibold text-link hover:text-link-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
          <span className="group-open:hidden">Show details</span>
          <span className="hidden group-open:inline">Hide details</span>
          <ChevronDown
            aria-hidden="true"
            className="size-5 transition-transform group-open:rotate-180 motion-reduce:transition-none"
          />
        </summary>
        <div className="grid gap-x-8 gap-y-4 pt-2 md:grid-cols-2">
          <CountList
            title="Phones that get push"
            rows={s.phones}
            empty="No phones registered yet."
          />
          <CountList
            title="In the app only (no phone registered)"
            rows={s.inAppOnly}
            empty="Everyone has a phone registered."
          />
          <CountList
            title="Last 24 hours"
            rows={s.outcomes}
            empty="Nothing sent in the last day."
          />
          <CountList
            title="Why push didn't reach a phone"
            rows={s.problems}
            empty="No delivery problems in the last day."
          />
        </div>
      </details>
    </div>
  );
}

/**
 * Whether this society's notifications reach phones: registered phones, who
 * only sees messages in the app, and the last day's outcomes and problems.
 */
export function NotificationHealthCard() {
  return (
    <Can permission={PERMISSIONS.REPORTS_READ}>
      <Card padding="md" testID="notification-health">
        <Heading level={2} className="mb-2 text-headline">
          Notification delivery
        </Heading>
        <HealthBody />
      </Card>
    </Can>
  );
}
