'use client';

import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CalendarDays, Download } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState, type StatusTone } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  DataTable,
  DateField,
  EmptyState,
  PageHeader,
  Skeleton,
  Stat,
  StatusChip,
  TextLink,
  type DataColumn,
} from '@marzi/ui-web';

import { api, downloadAdminFile } from '@/lib/api';

interface AttendanceRecord {
  date: string;
  checkIn: string | null;
  checkOut: string | null;
  hoursWorked: number | null;
  late: boolean;
  status: 'PRESENT' | 'LATE' | 'ABSENT';
}

interface AttendanceSummary {
  totalDays: number;
  present: number;
  absent: number;
  late: number;
  avgHours: number;
}

interface AttendanceData {
  records: AttendanceRecord[];
  summary: AttendanceSummary;
}

const STATUS_META: Record<AttendanceRecord['status'], { label: string; tone: StatusTone }> = {
  PRESENT: { label: 'Present', tone: 'success' },
  LATE: { label: 'Late', tone: 'progress' },
  ABSENT: { label: 'Absent', tone: 'danger' },
};

function formatTime(iso: string | null) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    weekday: 'short',
  });
}

export default function StaffAttendancePage() {
  const { id: staffId } = useParams<{ id: string }>();

  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const [selectedMonth, setSelectedMonth] = useState(thisMonth);
  const [exporting, setExporting] = useState(false);

  const query = useQuery({
    queryKey: ['staff-attendance', staffId, selectedMonth],
    queryFn: () =>
      api.get<AttendanceData>(`/admin/staff/${staffId}/attendance?month=${selectedMonth}`),
    enabled: Boolean(staffId) && Boolean(selectedMonth),
  });
  const { data } = query;

  async function exportCsv() {
    setExporting(true);
    try {
      // The shared download sends the selected society, as every other export
      // does; the hand-rolled fetch here left it out.
      await downloadAdminFile(
        `/admin/staff/${staffId}/attendance/export?month=${selectedMonth}`,
        `attendance-${staffId}-${selectedMonth}.csv`,
      );
    } catch {
      toast.error('Export failed. Please try again.');
    } finally {
      setExporting(false);
    }
  }

  const columns: DataColumn<AttendanceRecord>[] = [
    { key: 'date', header: 'Date', cell: (r) => formatDate(r.date) },
    { key: 'in', header: 'Checked in', cell: (r) => formatTime(r.checkIn) },
    { key: 'out', header: 'Checked out', cell: (r) => formatTime(r.checkOut) },
    {
      key: 'hours',
      header: 'Hours',
      numeric: true,
      cell: (r) => (r.hoursWorked != null ? r.hoursWorked.toFixed(1) : '—'),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (r) => {
        const meta = STATUS_META[r.status];
        return <StatusChip tone={meta.tone}>{meta.label}</StatusChip>;
      },
    },
  ];

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Attendance"
        back={
          <TextLink asChild>
            <Link href={`/staff/${staffId}`}>
              <ArrowLeft aria-hidden="true" className="size-5" />
              Staff profile
            </Link>
          </TextLink>
        }
        actions={
          <div className="flex flex-wrap items-end gap-3">
            <DateField
              label="Month"
              mode="month"
              value={selectedMonth}
              max={thisMonth}
              onChangeText={setSelectedMonth}
            />
            <Button tone="outline" icon={<Download />} loading={exporting} onPress={exportCsv}>
              Export CSV
            </Button>
          </div>
        }
      />

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => false })}
        loading={<Skeleton height={320} />}
        onRetry={() => void query.refetch()}
        empty={{ title: 'No attendance' }}
      >
        {data ? (
          <div className="flex flex-col gap-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat label="Present" value={data.summary.present} hint="days" />
              <Stat label="Absent" value={data.summary.absent} hint="days" />
              <Stat label="Late" value={data.summary.late} hint="days" />
              <Stat
                label="Average hours"
                value={data.summary.avgHours.toFixed(1)}
                hint="hours a day"
              />
            </div>
            {data.records.length === 0 ? (
              <EmptyState
                icon={<CalendarDays aria-hidden="true" />}
                title="No attendance this month"
                body="Choose another month to see earlier days."
              />
            ) : (
              <DataTable
                caption="Daily attendance"
                density="compact"
                columns={columns}
                rows={data.records}
                rowKey={(r) => r.date}
              />
            )}
          </div>
        ) : null}
      </AsyncState>
    </div>
  );
}
