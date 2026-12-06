'use client';

import { useQuery } from '@tanstack/react-query';

import { Banner, Card, Heading, Skeleton, Text } from '@marzi/ui-web';

import { api } from '@/lib/api';
import { summariseNotificationHealth, type NotificationHealth } from '@/lib/notification-health';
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

  if (isLoading) return <Skeleton className="h-24 w-full" />;
  if (isError || !data) {
    return (
      <Text variant="body" tone="muted">
        Delivery details are unavailable right now. Notices still reach everyone&apos;s inbox.
      </Text>
    );
  }

  const s = summariseNotificationHealth(data);
  return (
    <div className="space-y-4">
      {s.warnings.map((w) => (
        <Banner key={w} tone="warning" title={w} announce={false} />
      ))}
      <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-4">
        <CountList title="Phones that get push" rows={s.phones} empty="No phones registered yet." />
        <CountList
          title="In the app only (no phone registered)"
          rows={s.inAppOnly}
          empty="Everyone has a phone registered."
        />
        <CountList title="Last 24 hours" rows={s.outcomes} empty="Nothing sent in the last day." />
        <CountList
          title="Why push didn't reach a phone"
          rows={s.problems}
          empty="No delivery problems in the last day."
        />
      </div>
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
      <Card padding="lg" className="mb-6" testID="notification-health">
        <Heading level={2} className="mb-4">
          Notification delivery
        </Heading>
        <HealthBody />
      </Card>
    </Can>
  );
}
