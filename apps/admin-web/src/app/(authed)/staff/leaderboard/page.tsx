'use client';

import { useQuery } from '@tanstack/react-query';
import { Award, Medal, Star, Trophy, Users } from 'lucide-react';
import { useState } from 'react';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Badge,
  Card,
  DataTable,
  PageHeader,
  SegmentedControl,
  Skeleton,
  Text,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { plural } from '@/lib/display';
import { rateView } from '@/lib/staff';

type StaffMember = {
  id: string;
  name: string;
  tasksCompleted: number;
  avgRating?: number;
  onTimeRate?: number;
  attendanceRate?: number;
  rank?: number;
  score?: number;
};

type Period = 'week' | 'month' | 'quarter';

const PERIOD_OPTIONS: { value: Period; label: string }[] = [
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'quarter', label: 'This quarter' },
];

const MEDALS = [
  { Icon: Trophy, place: '1st' },
  { Icon: Medal, place: '2nd' },
  { Icon: Award, place: '3rd' },
] as const;

const ON_TIME_BAR = { good: 0.8, fair: 0.6 };
const ATTENDANCE_BAR = { good: 0.9, fair: 0.75 };

type Ranked = StaffMember & { rank: number };

function Rating({ value }: { value?: number }) {
  if (value == null) return <Text tone="muted">—</Text>;
  return (
    <span className="inline-flex items-center gap-1 text-body">
      <Star aria-hidden="true" className="size-4 fill-current text-tone-progress-ink" />
      {value.toFixed(1)}
      <span className="sr-only"> out of 5</span>
    </span>
  );
}

function Rate({ rate, bar }: { rate?: number; bar: { good: number; fair: number } }) {
  const view = rateView(rate, bar);
  return rate == null ? <Text tone="muted">—</Text> : <Badge tone={view.tone}>{view.label}</Badge>;
}

const COLUMNS: DataColumn<Ranked>[] = [
  { key: 'rank', header: 'Rank', numeric: true, cell: (s) => `#${s.rank}` },
  { key: 'name', header: 'Name', cell: (s) => <Text variant="bodyStrong">{s.name}</Text> },
  { key: 'tasks', header: 'Tasks done', numeric: true, cell: (s) => s.tasksCompleted },
  { key: 'rating', header: 'Rating', cell: (s) => <Rating value={s.avgRating} /> },
  { key: 'onTime', header: 'On time', cell: (s) => <Rate rate={s.onTimeRate} bar={ON_TIME_BAR} /> },
  {
    key: 'attendance',
    header: 'Attendance',
    cell: (s) => <Rate rate={s.attendanceRate} bar={ATTENDANCE_BAR} />,
  },
];

export default function StaffLeaderboardPage() {
  const [period, setPeriod] = useState<Period>('month');

  const query = useQuery({
    queryKey: ['staff-leaderboard', period],
    // The API takes WEEK/MONTH/QUARTER; this sent lower case, every request
    // was a 400, and a "fallback" listed raw staff rows instead — blank names,
    // zero counts, a period picker that did nothing.
    queryFn: () => api.get<StaffMember[]>(`/staff/leaderboard?period=${period.toUpperCase()}`),
  });

  const ranked: Ranked[] = (Array.isArray(query.data) ? query.data : []).map((s, i) => ({
    ...s,
    rank: s.rank ?? i + 1,
  }));
  const podium = ranked.slice(0, 3);
  const rest = ranked.slice(3);

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Staff leaderboard"
        description="Who is doing the most, and doing it well."
        actions={
          <SegmentedControl<Period>
            accessibilityLabel="Period"
            value={period}
            onChange={setPeriod}
            options={PERIOD_OPTIONS}
          />
        }
      />

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => ranked.length === 0 })}
        loading={
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} height={160} />
              ))}
            </div>
            <Skeleton height={192} />
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Users aria-hidden="true" />,
          title: 'Nothing to rank yet',
          body: 'Rankings appear once staff complete tasks in this period.',
        }}
      >
        <div className="flex flex-col gap-6">
          <ol className="grid gap-4 sm:grid-cols-3" aria-label="Top three">
            {podium.map((s, i) => {
              const { Icon, place } = MEDALS[i];
              return (
                <li key={s.id}>
                  <Card variant="tinted" tint={i === 0 ? 'progress' : 'neutral'}>
                    <div className="flex flex-col items-center gap-2 text-center">
                      <Icon aria-hidden="true" className="size-8 text-primary-ink" />
                      <Text variant="overline" tone="muted">
                        {place}
                      </Text>
                      <Text variant="headline">{s.name}</Text>
                      <Text variant="bodyStrong" tone="primary">
                        {plural(s.tasksCompleted, 'task')}
                      </Text>
                      <Rating value={s.avgRating} />
                    </div>
                  </Card>
                </li>
              );
            })}
          </ol>
          {rest.length ? (
            <DataTable
              caption="Everyone else"
              density="compact"
              columns={COLUMNS}
              rows={rest}
              rowKey={(s) => s.id}
            />
          ) : null}
        </div>
      </AsyncState>
    </div>
  );
}
