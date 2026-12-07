'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BarChart3 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  Card,
  DataTable,
  EmptyState,
  Heading,
  PageHeader,
  Select,
  Skeleton,
  Stat,
  StatusChip,
  Text,
  TextLink,
  type DataColumn,
} from '@marzi/ui-web';

import { downloadAdminFile, api } from '@/lib/api';
import { plural } from '@/lib/display';
import { AGING_ROWS, reportAmount, reportMonth } from '@/lib/maintenance';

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

type AgingRow = (typeof AGING_ROWS)[number] & AgingBucket;

const EMPTY_BUCKET: AgingBucket = { count: 0, amount: 0 };

const BACK = (
  <TextLink asChild>
    <Link href="/maintenance">
      <ArrowLeft aria-hidden="true" className="size-5" />
      Maintenance
    </Link>
  </TextLink>
);

const AGING_COLUMNS: DataColumn<AgingRow>[] = [
  {
    key: 'bucket',
    header: 'Bucket',
    cell: (r) => <StatusChip tone={r.tone}>{r.label}</StatusChip>,
  },
  { key: 'count', header: 'Bills', numeric: true, cell: (r) => r.count ?? 0 },
  {
    key: 'amount',
    header: 'Amount',
    numeric: true,
    cell: (r) => <Text variant="bodyStrong">{reportAmount(r.amount)}</Text>,
  },
];

const TREND_COLUMNS: DataColumn<MonthlyTrendItem>[] = [
  {
    key: 'month',
    header: 'Month',
    cell: (r) => <Text variant="bodyStrong">{reportMonth(r.month)}</Text>,
  },
  { key: 'billed', header: 'Billed', numeric: true, cell: (r) => reportAmount(r.billed) },
  {
    key: 'collected',
    header: 'Collected',
    numeric: true,
    cell: (r) => <span className="text-tone-success-ink">{reportAmount(r.collected)}</span>,
  },
  {
    key: 'outstanding',
    header: 'Outstanding',
    numeric: true,
    cell: (r) => {
      const outstanding = r.billed - r.collected;
      return (
        <span
          className={
            outstanding > 0 ? 'font-semibold text-tone-danger-ink' : 'text-muted-foreground'
          }
        >
          {reportAmount(outstanding)}
        </span>
      );
    },
  },
];

export default function MaintenanceReportsPage() {
  const currentYear = new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState(currentYear);
  const [exporting, setExporting] = useState(false);

  const yearOptions = [currentYear, currentYear - 1, currentYear - 2, currentYear - 3];

  const query = useQuery({
    queryKey: ['maintenance-reports', selectedYear],
    queryFn: () => api.get<ReportsData>(`/admin/maintenance/reports?year=${selectedYear}`),
  });
  const { data } = query;

  async function handleExport() {
    setExporting(true);
    try {
      // The shared download sends the selected society, as every other export
      // does; this one sent only the token, so a super-admin working in another
      // society got their home society's report.
      await downloadAdminFile(
        `/admin/maintenance/reports/export?year=${selectedYear}`,
        `maintenance-report-${selectedYear}.csv`,
      );
    } catch {
      toast.error('Export failed. Please try again.');
    } finally {
      setExporting(false);
    }
  }

  const agingRows: AgingRow[] = AGING_ROWS.map((row) => ({
    ...row,
    // Buckets used to arrive as bare numbers, so `bucket.amount` was undefined.
    ...(data?.agingBuckets?.[row.key] ?? EMPTY_BUCKET),
  }));
  const rate = data?.summary.collectionRate;

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        back={BACK}
        title="Financial reports"
        description="Billing and collection for the year, and what is overdue."
        actions={
          <div className="flex flex-wrap items-end gap-3">
            <Select<string>
              label="Year"
              value={String(selectedYear)}
              onChange={(y) => setSelectedYear(Number(y))}
              options={yearOptions.map((y) => ({ value: String(y), label: String(y) }))}
            />
            <Button loading={exporting} onPress={() => void handleExport()}>
              Export CSV
            </Button>
          </div>
        }
      />

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => !data })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={88} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <BarChart3 aria-hidden="true" />,
          title: 'No report for this year',
          body: 'Choose another year.',
        }}
      >
        {data ? (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Stat label="Total billed" value={reportAmount(data.summary.totalBilled)} />
              <Stat label="Total collected" value={reportAmount(data.summary.totalCollected)} />
              <Stat
                label="Outstanding"
                hint="Unpaid"
                value={reportAmount(data.summary.outstanding ?? data.summary.totalOutstanding)}
              />
            </div>

            {typeof rate === 'number' ? (
              <Card>
                <div className="flex flex-wrap items-center gap-6">
                  <div className="flex flex-col">
                    <Text variant="label" id="report-collection-rate">
                      Collection rate
                    </Text>
                    <Text variant="title2">{rate}%</Text>
                  </div>
                  <div
                    role="progressbar"
                    aria-labelledby="report-collection-rate"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.min(100, Math.max(0, rate))}
                    className="h-2 min-w-40 flex-1 overflow-hidden rounded-full bg-muted"
                  >
                    <div
                      className="h-full bg-tone-success-ink"
                      style={{ width: `${Math.min(100, Math.max(0, rate))}%` }}
                    />
                  </div>
                  {typeof data.summary.billCount === 'number' ? (
                    <Text variant="caption" tone="muted">
                      {plural(data.summary.billCount, 'bill')}
                    </Text>
                  ) : null}
                </div>
              </Card>
            ) : null}

            <section className="flex flex-col gap-3" aria-labelledby="aging-heading">
              <Heading level={2} id="aging-heading">
                Aging buckets
              </Heading>
              <DataTable
                caption="Unpaid bills by how long they have been due"
                density="compact"
                columns={AGING_COLUMNS}
                rows={agingRows}
                rowKey={(r) => r.key}
              />
            </section>

            <section className="flex flex-col gap-3" aria-labelledby="trend-heading">
              <Heading level={2} id="trend-heading">
                Monthly trend — {selectedYear}
              </Heading>
              {data.monthlyTrend?.length ? (
                <DataTable
                  caption={`Billed and collected each month of ${selectedYear}`}
                  density="compact"
                  columns={TREND_COLUMNS}
                  rows={data.monthlyTrend}
                  rowKey={(r) => r.month}
                />
              ) : (
                <EmptyState compact title="No data for this year yet." />
              )}
            </section>
          </div>
        ) : null}
      </AsyncState>
    </div>
  );
}
