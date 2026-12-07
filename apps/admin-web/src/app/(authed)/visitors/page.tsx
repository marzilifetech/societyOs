'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { useState } from 'react';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Badge,
  Button,
  ChipGroup,
  ConfirmDialog,
  DataTable,
  PageHeader,
  SegmentedControl,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  showToast,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { dateRange, flatLabel } from '@/lib/display';
import { useUrlState } from '@/lib/url-state';
import {
  STATUS_FILTERS,
  filterVisitors,
  visitorActions,
  visitorApprovalView,
  visitorCounts,
  visitorStatusView,
  visitorsQuery,
  visitTimes,
  type AdminVisitor,
  type ApprovalFilter,
  type DateFilter,
  type StatusFilter,
} from '@/lib/visitors';

const DATE_OPTIONS: { value: DateFilter; label: string }[] = [
  { value: 'TODAY', label: 'Today' },
  { value: 'WEEK', label: 'This week' },
  { value: 'ALL', label: 'All' },
];
const DATE_VALUES = DATE_OPTIONS.map((o) => o.value);
const APPROVAL_FILTERS: readonly ApprovalFilter[] = ['ALL', 'NEEDS_APPROVAL'];

const failed = (fallback: string) => (err: unknown) =>
  showToast({ tone: 'danger', message: (err as Error)?.message || fallback });

function LoadingRows() {
  return (
    <div className="flex flex-col gap-3 rounded-card border border-card-border bg-card p-4">
      {Array.from({ length: 5 }, (_, i) => (
        <Skeleton key={i} height={44} />
      ))}
    </div>
  );
}

export default function VisitorsPage() {
  const qc = useQueryClient();
  const [dateFilter, setDateFilter] = useUrlState<DateFilter>('date', 'TODAY', DATE_VALUES);
  const [statusFilter, setStatusFilter] = useUrlState<StatusFilter>(
    'status',
    'ALL',
    STATUS_FILTERS,
  );
  const [approvalFilter, setApprovalFilter] = useUrlState<ApprovalFilter>(
    'approval',
    'ALL',
    APPROVAL_FILTERS,
  );
  const [search, setSearch] = useState('');
  const [rejecting, setRejecting] = useState<AdminVisitor | null>(null);

  const query = useQuery({
    queryKey: ['admin-visitors', dateFilter, statusFilter],
    queryFn: () => api.get<AdminVisitor[]>(visitorsQuery(dateFilter, statusFilter)),
  });
  const visitors = query.data ?? [];
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin-visitors'] });

  const checkIn = useMutation({
    mutationFn: (v: AdminVisitor) => api.post('/visitors/check-in', { qrToken: v.qrToken }),
    onSuccess: (_d, v) => {
      showToast({ tone: 'success', message: `${v.name} is checked in.` });
      void refresh();
    },
    onError: failed('Could not check the visitor in. Please try again.'),
  });
  const checkOut = useMutation({
    mutationFn: (v: AdminVisitor) => api.patch(`/visitors/${v.id}/check-out`, {}),
    onSuccess: (_d, v) => {
      showToast({ tone: 'success', message: `${v.name} is checked out.` });
      void refresh();
    },
    onError: failed('Could not check the visitor out. Please try again.'),
  });
  const approve = useMutation({
    mutationFn: (v: AdminVisitor) => api.patch(`/admin/visitors/${v.id}/approve`, {}),
    onSuccess: (_d, v) => {
      showToast({ tone: 'success', message: `${v.name} is approved. The gate can let them in.` });
      void refresh();
    },
    onError: failed('Could not approve the visitor. Please try again.'),
  });
  const reject = useMutation({
    mutationFn: (v: AdminVisitor) => api.patch(`/admin/visitors/${v.id}/reject`, {}),
    onSuccess: (_d, v) => {
      showToast({ tone: 'success', message: `${v.name} won’t be let in.` });
      void refresh();
    },
    onError: failed('Could not reject the visitor. Please try again.'),
  });

  const counts = visitorCounts(visitors);
  const shown = filterVisitors(visitors, { approval: approvalFilter, search });
  const state = resolveAsyncState(query, { isEmpty: () => shown.length === 0 });
  /** True for the one row whose action is in flight, so only its button spins. */
  const busy = (m: { isPending: boolean; variables?: AdminVisitor }, v: AdminVisitor) =>
    m.isPending && m.variables?.id === v.id;

  const columns: DataColumn<AdminVisitor>[] = [
    {
      key: 'visitor',
      header: 'Visitor',
      cell: (v) => (
        <div className="flex min-w-48 flex-col gap-1">
          <Text as="span" variant="bodyStrong">
            {v.name}
          </Text>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={v.type === 'DELIVERY' ? 'progress' : 'neutral'}>
              {v.type === 'DELIVERY' ? 'Delivery' : 'Guest'}
            </Badge>
            {v.deliveryPartner ? (
              <Text as="span" variant="caption" tone="muted">
                {v.deliveryPartner}
              </Text>
            ) : null}
            {v.phone ? (
              <Text as="span" variant="caption" tone="muted">
                {v.phone}
              </Text>
            ) : null}
          </div>
        </div>
      ),
    },
    {
      key: 'purpose',
      header: 'Purpose',
      cell: (v) => <span className="block min-w-32">{v.purpose || '—'}</span>,
    },
    {
      key: 'host',
      header: 'Visiting',
      cell: (v) => (
        <div className="flex flex-col">
          <Text as="span" variant="body" className="whitespace-nowrap">
            {v.resident?.name ?? '—'}
          </Text>
          <Text as="span" variant="caption" tone="muted">
            {flatLabel({ block: v.resident?.unit?.tower, number: v.resident?.unit?.flatNumber })}
          </Text>
        </div>
      ),
    },
    {
      key: 'times',
      header: 'When',
      cell: (v) => {
        const valid = dateRange(v.validFrom, v.validTill);
        return (
          <div className="flex flex-col whitespace-nowrap">
            <Text as="span" variant="caption">
              {visitTimes(v)}
            </Text>
            {valid !== '—' ? (
              <Text as="span" variant="caption" tone="muted">
                Valid {valid}
              </Text>
            ) : null}
          </div>
        );
      },
    },
    {
      key: 'status',
      header: 'Status',
      cell: (v) => {
        const status = visitorStatusView(v.status);
        const approval = visitorApprovalView(v.approvalStatus);
        return (
          <div className="flex flex-col gap-1">
            <StatusChip tone={status.tone}>{status.label}</StatusChip>
            <StatusChip tone={approval.tone}>{approval.label}</StatusChip>
          </div>
        );
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (v) => (
        <div className="flex items-center justify-end gap-2">
          {visitorActions(v).map((action) => {
            switch (action) {
              case 'approve':
                return (
                  <Button
                    key={action}
                    size="sm"
                    loading={busy(approve, v)}
                    onPress={() => approve.mutate(v)}
                    accessibilityLabel={`Approve ${v.name}`}
                  >
                    Approve
                  </Button>
                );
              case 'reject':
                return (
                  <Button
                    key={action}
                    size="sm"
                    tone="outline"
                    loading={busy(reject, v)}
                    onPress={() => setRejecting(v)}
                    accessibilityLabel={`Reject ${v.name}`}
                  >
                    Reject
                  </Button>
                );
              case 'check-in':
                return (
                  <Button
                    key={action}
                    size="sm"
                    tone="secondary"
                    loading={busy(checkIn, v)}
                    onPress={() => checkIn.mutate(v)}
                    accessibilityLabel={`Check in ${v.name}`}
                  >
                    Check in
                  </Button>
                );
              case 'check-out':
                return (
                  <Button
                    key={action}
                    size="sm"
                    tone="outline"
                    loading={busy(checkOut, v)}
                    onPress={() => checkOut.mutate(v)}
                    accessibilityLabel={`Check out ${v.name}`}
                  >
                    Check out
                  </Button>
                );
              default:
                return null;
            }
          })}
        </div>
      ),
    },
  ];

  const statusOptions = STATUS_FILTERS.map((f) => ({
    value: f,
    label: `${f === 'ALL' ? 'All' : visitorStatusView(f).label} (${counts[f]})`,
  }));

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Visitors"
        description="Who is expected, who is inside, and who is waiting for a resident to answer."
      />

      <div className="flex flex-col gap-4">
        <div className="max-w-md">
          <SegmentedControl
            accessibilityLabel="Period"
            options={DATE_OPTIONS}
            value={dateFilter}
            onChange={setDateFilter}
          />
        </div>
        <ChipGroup
          accessibilityLabel="Approval"
          options={[
            { value: 'ALL', label: 'All visitors' },
            { value: 'NEEDS_APPROVAL', label: `Waiting for approval (${counts.needsApproval})` },
          ]}
          value={[approvalFilter]}
          onChange={(next) => setApprovalFilter(next[0] ?? 'ALL')}
        />
        <ChipGroup
          accessibilityLabel="Status"
          options={statusOptions}
          value={[statusFilter]}
          onChange={(next) => setStatusFilter(next[0] ?? 'ALL')}
        />
        <div className="max-w-md">
          <TextField
            label="Search visitors"
            placeholder="Name, phone, purpose or resident"
            value={search}
            onChangeText={setSearch}
          />
        </div>
      </div>

      <AsyncState
        state={state}
        loading={<LoadingRows />}
        onRetry={() => void query.refetch()}
        empty={{
          title: search || approvalFilter !== 'ALL' ? 'No visitors match' : 'No visitors yet',
          body:
            search || approvalFilter !== 'ALL'
              ? 'Try another search or filter.'
              : 'Visitors appear here as residents and the gate add them.',
          icon: <KeyRound />,
        }}
      >
        <DataTable
          caption="Visitors"
          columns={columns}
          rows={shown}
          rowKey={(v) => v.id}
          density="compact"
        />
      </AsyncState>

      <ConfirmDialog
        visible={rejecting != null}
        title={`Reject ${rejecting?.name ?? 'this visitor'}?`}
        body="The gate will be told not to let them in. The resident can invite them again later."
        confirmLabel="Reject visitor"
        cancelLabel="Keep waiting"
        destructive
        onConfirm={() => {
          if (rejecting) reject.mutate(rejecting);
          setRejecting(null);
        }}
        onCancel={() => setRejecting(null)}
      />
    </div>
  );
}
