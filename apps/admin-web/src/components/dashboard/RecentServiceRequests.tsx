'use client';

import { Wrench } from 'lucide-react';
import Link from 'next/link';

import { formatWhen, resolveAsyncState } from '@marzi/ui-core';
import { AsyncState, Card, Heading, Skeleton, StatusChip, Text, TextLink } from '@marzi/ui-web';

import { useRecentServiceRequests } from '@/components/dashboard/queries';
import { serviceRequestStatus } from '@/lib/display';

/** The five newest service requests, each with where it stands. */
export function RecentServiceRequests() {
  const query = useRecentServiceRequests();
  const rows = query.data ?? [];
  const state = resolveAsyncState(query, { isEmpty: () => rows.length === 0 });

  return (
    <Card padding="md">
      <section aria-labelledby="recent-sr-heading" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <Heading level={2} id="recent-sr-heading">
            Recent service requests
          </Heading>
          <TextLink asChild chevron className="shrink-0 whitespace-nowrap">
            <Link href="/service-requests">See all</Link>
          </TextLink>
        </div>
        <AsyncState
          state={state}
          loading={<Skeleton height={160} />}
          onRetry={() => void query.refetch()}
          empty={{
            compact: true,
            title: 'No service requests yet',
            body: 'Requests from residents appear here.',
            icon: <Wrench />,
          }}
        >
          <ul className="m-0 flex list-none flex-col p-0">
            {rows.map((sr) => (
              <li
                key={sr.id}
                className="flex items-center gap-4 border-b border-border py-3 last:border-b-0"
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <Text as="span" variant="bodyStrong" numberOfLines={1}>
                    {sr.category}
                  </Text>
                  {sr.description ? (
                    <Text as="span" variant="caption" tone="muted" numberOfLines={1}>
                      {sr.description}
                    </Text>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
                  <StatusChip tone={serviceRequestStatus(sr.status).tone}>
                    {serviceRequestStatus(sr.status).label}
                  </StatusChip>
                  <Text as="span" variant="caption" tone="muted">
                    {formatWhen(new Date(sr.createdAt))}
                  </Text>
                </div>
              </li>
            ))}
          </ul>
        </AsyncState>
      </section>
    </Card>
  );
}
