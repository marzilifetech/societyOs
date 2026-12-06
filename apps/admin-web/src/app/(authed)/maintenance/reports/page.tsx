'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/display';

interface AgingBucket {
  count: number;
  amount: number;
}

interface AgingBuckets {
  current: AgingBucket;
  overdue30: AgingBucket;
  overdue60: AgingBucket;
  overdue90: AgingBucket;
}

interface MonthlyTrendItem {
  month: string;
  billed: number;
  collected: number;
}

interface ReportSummary {
  totalBilled: number;
  totalCollected: number;
  /** Canonical key. `totalOutstanding` is the legacy alias. */
  outstanding?: number;
  totalOutstanding?: number;
  collectionRate?: number;
  billCount?: number;
}

interface ReportsData {
  summary: ReportSummary;
  agingBuckets: AgingBuckets;
  monthlyTrend: MonthlyTrendItem[];
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/v1';

/**
 * Tolerates null/undefined instead of throwing.
 *
 * `fmt(data.summary.outstanding)` on a payload that only carried
 * `totalOutstanding` threw `Cannot read properties of undefined (reading
 * 'toLocaleString')`, which took the whole Reports page down — the "Reports
 * section can't be viewed" report. The API is fixed; this keeps one bad field
 * from ever blanking the page again.
 */
function fmt(amount: number | null | undefined) {
  const n = Number(amount);
  return `₹${(Number.isFinite(n) ? n : 0).toLocaleString('en-IN')}`;
}

const EMPTY_BUCKET: AgingBucket = { count: 0, amount: 0 };

const AGING_ROWS = [
  { key: 'current' as const, label: 'Current (0–30 days)', color: 'bg-green-100 text-green-700' },
  { key: 'overdue30' as const, label: 'Overdue 30–60 days', color: 'bg-amber-100 text-amber-700' },
  {
    key: 'overdue60' as const,
    label: 'Overdue 60–90 days',
    color: 'bg-orange-100 text-orange-700',
  },
  { key: 'overdue90' as const, label: 'Overdue 90+ days', color: 'bg-red-100 text-red-700' },
];

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function monthLabel(isoMonth: string) {
  const [, mm] = isoMonth.split('-');
  return MONTH_NAMES[parseInt(mm, 10) - 1] ?? isoMonth;
}

export default function MaintenanceReportsPage() {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [exporting, setExporting] = useState(false);

  const yearOptions = [currentYear, currentYear - 1, currentYear - 2, currentYear - 3];

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['maintenance-reports', selectedYear],
    queryFn: () => api.get<ReportsData>(`/admin/maintenance/reports?year=${selectedYear}`),
  });

  async function handleExport() {
    setExporting(true);
    try {
      const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
      const url = `${BASE_URL}/admin/maintenance/reports/export?year=${selectedYear}`;
      const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `maintenance-report-${selectedYear}.csv`;
      a.click();
      URL.revokeObjectURL(a.href);
    } catch {
      toast.error('Export failed. Please try again.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Link
            href="/maintenance"
            className="inline-flex items-center gap-1 text-sm text-primary-600 hover:underline"
          >
            <ArrowLeft className="h-4 w-4" /> Maintenance
          </Link>
          <h1 className="text-2xl font-bold text-gray-900">Financial Reports</h1>
        </div>
        <div className="flex items-center gap-3">
          <select
            className="rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm outline-none focus:border-primary-400"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
          <button
            className="rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-600 disabled:opacity-40"
            onClick={handleExport}
            disabled={exporting}
          >
            {exporting ? 'Exporting…' : 'Export CSV'}
          </button>
        </div>
      </div>

      {isLoading ? (
        <div className="py-16 text-center text-gray-400">Loading…</div>
      ) : isError ? (
        <ErrorState onRetry={refetch} message="Reports couldn't be loaded. Please try again." />
      ) : !data ? null : (
        <>
          {/* Summary cards */}
          <div className="mb-6 grid grid-cols-3 gap-4">
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <p className="mb-1 text-sm text-gray-500">Total Billed</p>
              <p className="text-2xl font-bold text-gray-900">{fmt(data.summary.totalBilled)}</p>
            </div>
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <p className="mb-1 text-sm text-gray-500">Total Collected</p>
              <p className="text-2xl font-bold text-green-600">
                {fmt(data.summary.totalCollected)}
              </p>
            </div>
            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <p className="mb-1 text-sm text-gray-500">Outstanding</p>
              <p className="text-2xl font-bold text-red-500">
                {fmt(data.summary.outstanding ?? data.summary.totalOutstanding)}
              </p>
              <span className="mt-1 inline-block rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-600">
                Unpaid
              </span>
            </div>
          </div>

          {typeof data.summary.collectionRate === 'number' && (
            <div className="mb-6 flex items-center gap-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
              <div>
                <p className="mb-1 text-sm text-gray-500">Collection rate</p>
                <p className="text-2xl font-bold text-gray-900">{data.summary.collectionRate}%</p>
              </div>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                <div
                  className="h-full bg-green-500"
                  style={{ width: `${Math.min(100, Math.max(0, data.summary.collectionRate))}%` }}
                />
              </div>
              {typeof data.summary.billCount === 'number' && (
                <p className="shrink-0 text-sm text-gray-400">
                  {plural(data.summary.billCount, 'bill')}
                </p>
              )}
            </div>
          )}

          {/* Aging buckets */}
          <div className="mb-6 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
            <div className="border-b border-gray-50 px-5 py-4">
              <h2 className="font-semibold text-gray-900">Aging Buckets</h2>
            </div>
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  {['Bucket', 'Count', 'Amount'].map((h) => (
                    <th
                      key={h}
                      className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {AGING_ROWS.map(({ key, label, color }) => {
                  // Buckets used to arrive as bare numbers, so `bucket.amount`
                  // was undefined and `fmt()` threw.
                  const bucket = data.agingBuckets?.[key] ?? EMPTY_BUCKET;
                  return (
                    <tr key={key} className="hover:bg-gray-50">
                      <td className="px-5 py-3 text-sm text-gray-700">
                        <span
                          className={cn('mr-2 rounded-full px-2.5 py-1 text-xs font-medium', color)}
                        >
                          {label}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-sm font-medium text-gray-900">
                        {bucket.count ?? 0}
                      </td>
                      <td className="px-5 py-3 text-sm font-semibold text-gray-900">
                        {fmt(bucket.amount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Monthly trend */}
          <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
            <div className="border-b border-gray-50 px-5 py-4">
              <h2 className="font-semibold text-gray-900">Monthly Trend — {selectedYear}</h2>
            </div>
            {!data.monthlyTrend?.length ? (
              <div className="py-10 text-center text-sm text-gray-400">
                No data for this year yet.
              </div>
            ) : (
              <table className="w-full">
                <thead className="bg-gray-50">
                  <tr>
                    {['Month', 'Billed', 'Collected', 'Outstanding'].map((h) => (
                      <th
                        key={h}
                        className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500"
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {(data.monthlyTrend ?? []).map((row) => {
                    const outstanding = row.billed - row.collected;
                    return (
                      <tr key={row.month} className="hover:bg-gray-50">
                        <td className="px-5 py-3 text-sm font-medium text-gray-900">
                          {monthLabel(row.month)}
                        </td>
                        <td className="px-5 py-3 text-sm text-gray-700">{fmt(row.billed)}</td>
                        <td className="px-5 py-3 text-sm font-medium text-green-600">
                          {fmt(row.collected)}
                        </td>
                        <td className="px-5 py-3 text-sm">
                          <span
                            className={cn(
                              'font-medium',
                              outstanding > 0 ? 'text-red-500' : 'text-gray-400',
                            )}
                          >
                            {fmt(outstanding)}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}
