'use client';

import { useQuery } from '@tanstack/react-query';

import { Card, Skeleton, Text } from '@marzi/ui-web';

import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { moneyTiles, type MoneySnapshot } from '@/lib/dashboard';
import { useAuthStore } from '@/store/auth.store';

const INK = {
  success: 'text-tone-success-ink',
  warning: 'text-tone-warning-ink',
  danger: 'text-tone-danger-ink',
  neutral: 'text-foreground',
  info: 'text-tone-info-ink',
  progress: 'text-tone-progress-ink',
} as const;

const LABELS = ['Collected', 'Outstanding', 'Overdue'];

/**
 * Collected, outstanding and overdue maintenance for the period.
 *
 * Display only, approved by the owner on 2026-12-06: same endpoint, same
 * figures, now in the design system's tones with Indian digit grouping, and
 * stacked on a phone instead of overflowing it.
 */
export function FinancialSnapshot() {
  const societyId = useAuthStore(
    (s: { user: { societyId: string } | null }) => s.user?.societyId ?? 'default',
  );
  const { data: financial } = useQuery({
    queryKey: ['financial', societyId],
    queryFn: () => api.get<MoneySnapshot>('/admin/dashboard/financial'),
  });

  return (
    <section aria-label="Maintenance money this period">
      <ul className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-3">
        {financial
          ? moneyTiles(financial).map((tile) => (
              <li key={tile.label}>
                <Card padding="lg" className="h-full">
                  <dl className="m-0 flex flex-col gap-1">
                    <Text as="dt" variant="overline" tone="muted">
                      {tile.label}
                    </Text>
                    <dd className={cn('m-0 text-title-1 tabular-nums', INK[tile.tone])}>
                      {tile.value}
                    </dd>
                    <Text as="dd" variant="caption" tone="muted" className="m-0">
                      {financial.period}
                    </Text>
                  </dl>
                </Card>
              </li>
            ))
          : LABELS.map((label) => (
              <li key={label}>
                <Card padding="lg">
                  <Text variant="overline" tone="muted">
                    {label}
                  </Text>
                  <Skeleton height={36} />
                </Card>
              </li>
            ))}
      </ul>
    </section>
  );
}
