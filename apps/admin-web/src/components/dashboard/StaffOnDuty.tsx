'use client';

import { UserRound } from 'lucide-react';
import Link from 'next/link';

import { Card, EmptyState, Heading, Skeleton, StatusChip, Text, TextLink } from '@marzi/ui-web';

import { useAttendanceToday } from '@/components/dashboard/queries';
import { cn } from '@/lib/cn';
import { attendanceTiles } from '@/lib/dashboard';

const TILE_SURFACE = {
  success: 'bg-tone-success text-tone-success-ink border-tone-success-border',
  neutral: 'bg-tone-neutral text-tone-neutral-ink border-tone-neutral-border',
  info: 'bg-tone-info text-tone-info-ink border-tone-info-border',
  danger: 'bg-tone-danger text-tone-danger-ink border-tone-danger-border',
  warning: 'bg-tone-warning text-tone-warning-ink border-tone-warning-border',
  progress: 'bg-tone-progress text-tone-progress-ink border-tone-progress-border',
} as const;

/** Who is on site now, live from staff-app check-ins. */
export function StaffOnDuty() {
  const { data: attendance, isError, refetch } = useAttendanceToday();
  const onDuty = attendance?.staff.filter((s) => s.state === 'ON_DUTY') ?? [];

  return (
    <Card padding="md">
      <section aria-labelledby="on-duty-heading" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <Heading level={2} id="on-duty-heading">
              Staff on duty
            </Heading>
            <Text variant="caption" tone="muted">
              Live from staff app check-ins{attendance ? ` · ${attendance.summary.date}` : ''}
            </Text>
          </div>
          <TextLink asChild chevron className="shrink-0 whitespace-nowrap">
            <Link href="/staff">See all staff</Link>
          </TextLink>
        </div>

        {isError && !attendance ? (
          <div className="flex flex-wrap items-center gap-3">
            <Text tone="muted">Today’s attendance could not be loaded.</Text>
            <TextLink onPress={() => void refetch()}>Try again</TextLink>
          </div>
        ) : null}

        {!attendance && !isError ? <Skeleton height={80} /> : null}

        {attendance?.summary.totalStaff === 0 ? (
          <EmptyState compact title="No staff on record yet" icon={<UserRound />} />
        ) : null}

        {attendance && attendance.summary.totalStaff > 0 ? (
          <>
            <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 lg:grid-cols-4">
              {attendanceTiles(attendance.summary).map((tile) => (
                <li
                  key={tile.label}
                  className={cn('rounded-control border px-4 py-3', TILE_SURFACE[tile.tone])}
                >
                  <p className="m-0 text-title-2 tabular-nums">{tile.value}</p>
                  <p className="m-0 text-caption font-semibold">{tile.label}</p>
                </li>
              ))}
            </ul>

            <div className="flex flex-wrap items-center gap-3">
              <Text variant="caption" tone="muted">
                <span className="font-semibold text-foreground">{attendance.summary.present}</span>
                {` of ${attendance.summary.totalStaff} present (${attendance.summary.attendanceRate}%)`}
              </Text>
              {attendance.summary.late > 0 ? (
                <StatusChip tone="warning">{`${attendance.summary.late} late`}</StatusChip>
              ) : null}
            </div>

            {onDuty.length > 0 ? (
              <ul className="m-0 flex max-h-56 list-none flex-col overflow-y-auto p-0">
                {onDuty.map((s) => (
                  <li
                    key={s.staffId}
                    className="flex items-center justify-between gap-3 border-b border-border py-2 last:border-b-0"
                  >
                    <div className="flex min-w-0 flex-col">
                      <Text as="span" variant="bodyStrong" numberOfLines={1}>
                        {s.name}
                      </Text>
                      <Text as="span" variant="caption" tone="muted" numberOfLines={1}>
                        {s.designation}
                      </Text>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {s.isLate ? <StatusChip tone="warning">Late</StatusChip> : null}
                      <Text as="span" variant="caption" tone="muted">
                        In at {s.checkInIst?.slice(11) ?? '—'}
                      </Text>
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </>
        ) : null}
      </section>
    </Card>
  );
}
