'use client';

import { useQuery } from '@tanstack/react-query';
import { Trophy, Medal, Award, Star, Users } from 'lucide-react';
import { useState } from 'react';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/display';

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
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'This Month' },
  { value: 'quarter', label: 'This Quarter' },
];

const MEDAL_ICONS = [Trophy, Medal, Award] as const;
const MEDAL_ICON_COLORS = ['text-yellow-500', 'text-gray-400', 'text-amber-600'];
const PODIUM_COLORS = [
  'border-yellow-300 bg-yellow-50',
  'border-gray-300 bg-gray-50',
  'border-amber-400 bg-amber-50',
];
const PODIUM_LABEL_COLORS = ['text-yellow-600', 'text-gray-500', 'text-amber-700'];

function Stars({ rating }: { rating: number }) {
  const full = Math.floor(rating);
  return (
    <span className="inline-flex items-center gap-0.5 text-amber-400">
      {Array.from({ length: 5 }).map((_, i) => (
        <Star
          key={i}
          className={cn('h-3 w-3', i < full ? 'fill-amber-400' : 'fill-none text-gray-300')}
        />
      ))}
      <span className="ml-1 text-xs text-gray-500">({rating.toFixed(1)})</span>
    </span>
  );
}

export default function StaffLeaderboardPage() {
  const [period, setPeriod] = useState<Period>('month');

  const {
    data: leaderboardData,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['staff-leaderboard', period],
    // The API takes WEEK/MONTH/QUARTER; this sent lower case, every request
    // was a 400, and a "fallback" listed raw staff rows instead — blank names,
    // zero counts, a period picker that did nothing.
    queryFn: () => api.get<StaffMember[]>(`/staff/leaderboard?period=${period.toUpperCase()}`),
  });

  const staffArr: StaffMember[] = Array.isArray(leaderboardData) ? leaderboardData : [];

  const ranked = staffArr.map((s, i) => ({ ...s, rank: s.rank ?? i + 1 }));
  const podium = ranked.slice(0, 3);
  // Reorder podium: silver (2nd) | gold (1st) | bronze (3rd) for visual effect
  const podiumOrdered =
    podium.length >= 2 ? [podium[1], podium[0], podium[2]].filter(Boolean) : podium;
  const table = ranked.slice(3);

  // Rates arrive as fractions (0–1).
  const fmt = (n?: number) => (n != null ? `${Math.round(n * 100)}%` : '—');

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Staff Leaderboard</h1>
          <p className="mt-1 text-sm text-gray-500">Performance rankings across your team</p>
        </div>
        <div className="flex gap-2">
          {PERIOD_OPTIONS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPeriod(p.value)}
              className={cn(
                'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
                period === p.value
                  ? 'border-primary-500 bg-primary-500 text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
              )}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="space-y-4">
          <div className="flex justify-center gap-6">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-40 w-32 animate-pulse rounded-2xl bg-gray-100" />
            ))}
          </div>
          <div className="h-48 animate-pulse rounded-2xl bg-gray-100" />
        </div>
      ) : isError ? (
        <ErrorState onRetry={refetch} message="Leaderboard couldn't be loaded. Please try again." />
      ) : !ranked.length ? (
        <div className="py-16 text-center">
          <Users className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p className="text-sm text-gray-500">No staff performance data yet</p>
        </div>
      ) : (
        <>
          {/* Podium */}
          {podium.length > 0 && (
            <div className="mb-8 flex items-end justify-center gap-4">
              {podiumOrdered.map((s) => {
                // Map back to original rank index (0-based)
                const rankIdx = s.rank! - 1;
                const isGold = rankIdx === 0;
                const isSilver = rankIdx === 1;
                const podiumHeight = isGold ? 'h-40' : isSilver ? 'h-32' : 'h-28';
                const borderColor = PODIUM_COLORS[rankIdx] ?? PODIUM_COLORS[2];
                const labelColor = PODIUM_LABEL_COLORS[rankIdx] ?? PODIUM_LABEL_COLORS[2];
                const MedalIcon = MEDAL_ICONS[rankIdx] ?? MEDAL_ICONS[2];
                const medalColor = MEDAL_ICON_COLORS[rankIdx] ?? MEDAL_ICON_COLORS[2];
                return (
                  <div key={s.id} className="flex flex-col items-center gap-2">
                    <div
                      className={cn(
                        'flex w-28 flex-col items-center justify-center gap-1 rounded-2xl border-2 p-3',
                        podiumHeight,
                        borderColor,
                      )}
                    >
                      <MedalIcon className={cn('h-7 w-7', medalColor)} />
                      <p className="text-center text-sm font-bold leading-tight text-gray-900">
                        {s.name}
                      </p>
                      <p className={cn('text-xs font-semibold', labelColor)}>
                        {plural(s.tasksCompleted, 'task')}
                      </p>
                      {s.avgRating != null && (
                        <p className="inline-flex items-center gap-0.5 text-[10px] text-amber-500">
                          <Star className="h-3 w-3 fill-amber-400" /> {s.avgRating.toFixed(1)}
                        </p>
                      )}
                    </div>
                    <p className={cn('text-xs font-bold', labelColor)}>#{s.rank}</p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Table for rank 4+ */}
          {table.length > 0 && (
            <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-50">
                      <th className="w-12 px-5 py-3 text-center text-xs font-medium text-gray-500">
                        Rank
                      </th>
                      <th className="px-5 py-3 text-left text-xs font-medium text-gray-500">
                        Name
                      </th>
                      <th className="px-5 py-3 text-center text-xs font-medium text-gray-500">
                        Tasks
                      </th>
                      <th className="px-5 py-3 text-center text-xs font-medium text-gray-500">
                        Rating
                      </th>
                      <th className="px-5 py-3 text-center text-xs font-medium text-gray-500">
                        On-Time
                      </th>
                      <th className="px-5 py-3 text-center text-xs font-medium text-gray-500">
                        Attendance
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {table.map((s) => (
                      <tr
                        key={s.id}
                        className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50"
                      >
                        <td className="px-5 py-3 text-center font-medium text-gray-500">
                          #{s.rank}
                        </td>
                        <td className="px-5 py-3 font-medium text-gray-900">{s.name}</td>
                        <td className="px-5 py-3 text-center text-gray-600">{s.tasksCompleted}</td>
                        <td className="px-5 py-3 text-center">
                          {s.avgRating != null ? (
                            <Stars rating={s.avgRating} />
                          ) : (
                            <span className="text-gray-400">—</span>
                          )}
                        </td>
                        <td className="px-5 py-3 text-center">
                          <span
                            className={cn(
                              'text-xs font-medium',
                              (s.onTimeRate ?? 0) >= 0.8
                                ? 'text-green-600'
                                : (s.onTimeRate ?? 0) >= 0.6
                                  ? 'text-amber-600'
                                  : 'text-red-600',
                            )}
                          >
                            {fmt(s.onTimeRate)}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-center">
                          <span
                            className={cn(
                              'text-xs font-medium',
                              (s.attendanceRate ?? 0) >= 0.9
                                ? 'text-green-600'
                                : (s.attendanceRate ?? 0) >= 0.75
                                  ? 'text-amber-600'
                                  : 'text-red-600',
                            )}
                          >
                            {fmt(s.attendanceRate)}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
