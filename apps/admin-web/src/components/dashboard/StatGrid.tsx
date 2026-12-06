'use client';

import Link from 'next/link';

import { Banner, Stat } from '@marzi/ui-web';

import {
  useDashboardStats,
  usePendingResidents,
  type DashboardStats,
} from '@/components/dashboard/queries';
import { cn } from '@/lib/cn';

type StatCard = {
  label: string;
  href: string;
  value: (s: DashboardStats, pending: number) => number | string;
  hint?: string;
  /** Draws the eye when this is true: something here is waiting. */
  urgent?: (s: DashboardStats, pending: number) => boolean;
  /** How it draws the eye: an SOS is danger, a queue is a warning. */
  urgentTone?: 'danger' | 'warning';
};

const URGENT = {
  danger: 'border-tone-danger-border bg-tone-danger',
  warning: 'border-tone-warning-border bg-tone-warning',
} as const;

const CARDS: StatCard[] = [
  { label: 'Residents', href: '/residents', value: (s) => s.totalResidents },
  { label: 'Staff', href: '/staff', value: (s) => s.totalStaff },
  { label: 'Open requests', href: '/service-requests', value: (s) => s.openServiceRequests },
  { label: 'Visitors today', href: '/visitors', value: (s) => s.todayVisitors },
  { label: 'Overdue bills', href: '/maintenance', value: (s) => s.overdueMaintenanceBills },
  { label: 'Pending complaints', href: '/complaints', value: (s) => s.pendingComplaints },
  { label: 'Occupancy', href: '/flats', value: (s) => `${s.occupancyRate}%` },
  {
    label: 'Open SOS alerts',
    href: '/sos',
    value: (s) => s.activeAlerts,
    urgent: (s) => s.activeAlerts > 0,
    urgentTone: 'danger',
  },
  {
    label: 'Waiting for approval',
    href: '/residents',
    value: (_s, pending) => pending,
    hint: 'New residents',
    urgent: (_s, pending) => pending > 0,
    urgentTone: 'warning',
  },
];

/** The society in numbers. Each figure opens the page it counts. */
export function StatGrid() {
  const { data: stats, isPending, isError, refetch } = useDashboardStats();
  const { data: pending = [] } = usePendingResidents();

  return (
    <section aria-label="The society in numbers" className="flex flex-col gap-3">
      {isError && !stats ? (
        <Banner
          tone="danger"
          title="The numbers could not be loaded."
          body="Nothing is lost. The rest of the dashboard still works."
          action={{ label: 'Try again', onPress: () => void refetch() }}
        />
      ) : null}
      <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-3">
        {CARDS.map((card) => {
          const urgent = stats ? (card.urgent?.(stats, pending.length) ?? false) : false;
          return (
            <li key={card.label}>
              <Link
                href={card.href}
                className="group block rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
              >
                <Stat
                  label={card.label}
                  value={stats && !isPending ? card.value(stats, pending.length) : '—'}
                  hint={card.hint}
                  className={cn(
                    'h-full transition-shadow group-hover:shadow-card-raised motion-reduce:transition-none',
                    urgent && URGENT[card.urgentTone ?? 'warning'],
                  )}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
