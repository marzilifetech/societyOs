'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Receipt, Settings2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';

import { formatINR, resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Banner,
  Button,
  Card,
  ChipGroup,
  DataTable,
  Dialog,
  Heading,
  IconButton,
  PageHeader,
  SegmentedControl,
  Select,
  Skeleton,
  Stat,
  StatusChip,
  Text,
  TextField,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import type { MaintenanceBill } from '@societyos/api-client';

import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import {
  BILL_TABS,
  billActions,
  billSummary,
  billView,
  displayStatus,
  filterBills,
  rateLabel,
  reminderOutcome,
  type BillTab,
  type MaintenanceRate,
  type MaintenanceRemindResult,
} from '@/lib/maintenance';

/** Dry-run result (POST /admin/maintenance/bills/preview). */
type BillPreview = {
  period: string;
  dueDate: string;
  rate: MaintenanceRate;
  billCount: number;
  totalAmount: number;
  totalTravelPauseCredit: number;
  lines: Array<{
    flatId: string;
    flat: string;
    residentName: string | null;
    base: number;
    travelPauseCredit: number;
    total: number;
  }>;
  skipped: Array<{
    flatId: string;
    flat: string;
    reason: 'already_billed' | 'no_resident' | 'missing_area';
  }>;
  warnings: string[];
};
type PreviewLine = BillPreview['lines'][number];

const SKIP_REASON_LABEL: Record<BillPreview['skipped'][number]['reason'], string> = {
  already_billed: 'Already billed for this period',
  no_resident: 'No resident on record',
  missing_area: 'No area on record (needed for per-sqft)',
};

function unwrapEnvelopeData<T>(payload: unknown): T {
  if (
    payload !== null &&
    typeof payload === 'object' &&
    'data' in payload &&
    'meta' in payload &&
    'error' in payload &&
    (payload as { error: unknown }).error == null
  ) {
    return (payload as { data: T }).data;
  }
  return payload as T;
}

type BillWithResident = MaintenanceBill & {
  resident?: { name: string; unit?: { flatNumber: string; tower?: string } };
  paymentMethod?: string | null;
};

type NewStatus = 'PENDING' | 'PAID' | 'WAIVED';

/**
 * The rate card while it is being edited. Amounts stay text until Save, so
 * "12." can be typed on the way to "12.5"; Save sends the same numbers the
 * page always sent (`Number(text)`).
 */
type RateDraft = {
  mode: MaintenanceRate['mode'];
  flatRate: string;
  ratePerSqft: string;
  dueDay: string;
  overrides: Record<string, number>;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const dateLabel = (iso: string | Date, withYear: boolean) =>
  new Date(iso).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    ...(withYear ? { year: 'numeric' as const } : {}),
  });

const tabLabel = (tab: BillTab, overdueCount: number) => {
  if (tab === 'ALL') return 'All';
  if (tab === 'OVERDUE') return `Overdue${overdueCount > 0 ? ` (${overdueCount})` : ''}`;
  return billView(tab).label;
};

export default function MaintenancePage() {
  const qc = useQueryClient();
  const [confirm, confirmDialog] = useConfirm();
  const currentDate = new Date();
  const [selectedYear, setSelectedYear] = useState(currentDate.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(currentDate.getMonth() + 1);
  const [statusFilter, setStatusFilter] = useState<BillTab>('ALL');
  const [showGenerateForm, setShowGenerateForm] = useState(false);
  const [genYear, setGenYear] = useState(String(currentDate.getFullYear()));
  const [genMonth, setGenMonth] = useState(String(currentDate.getMonth() + 1));
  const [preview, setPreview] = useState<BillPreview | null>(null);
  const [showRateForm, setShowRateForm] = useState(false);
  const [rateDraft, setRateDraft] = useState<RateDraft | null>(null);

  // Update status dialog
  const [statusModalBill, setStatusModalBill] = useState<BillWithResident | null>(null);
  const [newStatus, setNewStatus] = useState<NewStatus>('PAID');
  const [paymentMethod, setPaymentMethod] = useState('');

  const query = useQuery({
    queryKey: ['admin-maintenance', selectedYear, selectedMonth],
    queryFn: () =>
      api.get<BillWithResident[]>(
        `/admin/maintenance/bills?year=${selectedYear}&month=${selectedMonth}`,
      ),
  });
  const bills = query.data;

  const sendReminderMutation = useMutation({
    mutationFn: async (id: string) => {
      const raw = await api.post<unknown>(`/admin/maintenance/bills/${id}/remind`, {});
      return unwrapEnvelopeData<MaintenanceRemindResult>(raw);
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['admin-maintenance'] });
      const outcome = reminderOutcome(data);
      if (outcome.ok) toast.success(outcome.message);
      else toast.error(outcome.message);
    },
    onError: (err: Error) => {
      toast.error(err?.message ?? 'Failed to send reminder.');
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status, pm }: { id: string; status: string; pm?: string }) =>
      api.patch(`/admin/maintenance/bills/${id}/status`, {
        status,
        paymentMethod: pm || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-maintenance'] });
      toast.success('Bill status updated.');
      setStatusModalBill(null);
      setPaymentMethod('');
    },
    onError: (err: Error) => toast.error(err?.message ?? 'Failed to update status.'),
  });

  /**
   * The society's maintenance rate card.
   *
   * Bill generation used to read a hardcoded base amount of zero, so it created
   * a full month of ₹0 bills and reported success. The rate now lives in
   * configuration and is editable here.
   */
  const { data: rateConfig } = useQuery({
    queryKey: ['maintenance-rate-config'],
    queryFn: () => api.get<MaintenanceRate>('/admin/maintenance/rate-config'),
  });

  const saveRateMutation = useMutation({
    mutationFn: (body: Partial<MaintenanceRate>) =>
      api.put<MaintenanceRate>('/admin/maintenance/rate-config', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['maintenance-rate-config'] });
      setShowRateForm(false);
      setPreview(null);
      toast.success('Maintenance rate saved.');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Could not save the rate.'),
  });

  /**
   * Dry run. Generation is a one-shot, irreversible, society-wide financial
   * write; the operator used to click Generate and find out afterwards.
   */
  const previewBillsMutation = useMutation({
    mutationFn: ({ year, month }: { year: number; month: number }) =>
      api.post<BillPreview>('/admin/maintenance/bills/preview', { year, month }),
    onSuccess: (data) => setPreview(data),
    onError: (err: Error) => toast.error(err.message ?? 'Could not build the preview.'),
  });

  const generateBillsMutation = useMutation({
    mutationFn: ({ year, month }: { year: number; month: number }) =>
      api.post<{ created?: number; totalAmount?: number | string } | undefined>(
        '/admin/maintenance/bills/generate',
        { year, month },
      ),
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['admin-maintenance'] });
      toast.success(
        `Generated ${data?.created ?? 0} bill(s)${
          data?.totalAmount
            ? ` totalling ₹${Number(data.totalAmount).toLocaleString('en-IN')}.`
            : '.'
        }`,
      );
      setShowGenerateForm(false);
      setPreview(null);
    },
    onError: (err: Error) => {
      toast.error(err.message ?? 'Failed to generate bills. Please try again.');
    },
  });

  function handlePreview() {
    const year = Number(genYear);
    const month = Number(genMonth);
    if (!year || month < 1 || month > 12) {
      toast.error('Please enter a valid year and month (1–12).');
      return;
    }
    setPreview(null);
    previewBillsMutation.mutate({ year, month });
  }

  async function handleGenerate() {
    if (!preview) {
      handlePreview();
      return;
    }
    if (preview.billCount === 0) {
      toast.error('Nothing to generate for this period.');
      return;
    }
    const total = `₹${preview.totalAmount.toLocaleString('en-IN')}`;
    const ok = await confirm({
      title: `Generate ${preview.billCount} bill(s) for ${preview.period}?`,
      body: `They total ${total}. This cannot be undone.`,
      confirmLabel: 'Generate bills',
    });
    if (!ok) return;
    const [y, m] = preview.period.split('-').map(Number);
    generateBillsMutation.mutate({ year: y, month: m });
  }

  function openStatusModal(bill: BillWithResident) {
    setStatusModalBill(bill);
    setNewStatus('PAID');
    setPaymentMethod(bill.paymentMethod ?? '');
  }

  function toggleRateForm() {
    setRateDraft(
      rateConfig
        ? {
            mode: rateConfig.mode,
            flatRate: String(rateConfig.flatRate),
            ratePerSqft: String(rateConfig.ratePerSqft),
            dueDay: String(rateConfig.dueDay),
            overrides: rateConfig.overrides,
          }
        : null,
    );
    setShowRateForm((v) => !v);
  }

  function saveRate(draft: RateDraft) {
    saveRateMutation.mutate({
      mode: draft.mode,
      flatRate: Number(draft.flatRate),
      ratePerSqft: Number(draft.ratePerSqft),
      dueDay: Number(draft.dueDay),
      overrides: draft.overrides,
    });
  }

  const now = new Date();
  const filtered = filterBills(bills ?? [], statusFilter, now);
  const summary = billSummary(bills ?? [], now);

  const previewColumns: DataColumn<PreviewLine>[] = [
    { key: 'flat', header: 'Unit', cell: (l) => <Text variant="bodyStrong">{l.flat}</Text> },
    { key: 'resident', header: 'Billed to', cell: (l) => l.residentName ?? '—' },
    { key: 'base', header: 'Base', numeric: true, cell: (l) => formatINR(l.base) },
    {
      key: 'credit',
      header: 'Credit',
      numeric: true,
      cell: (l) =>
        l.travelPauseCredit ? (
          <span className="text-tone-success-ink">{formatINR(-l.travelPauseCredit)}</span>
        ) : (
          '—'
        ),
    },
    {
      key: 'total',
      header: 'Total',
      numeric: true,
      cell: (l) => <Text variant="bodyStrong">{formatINR(l.total)}</Text>,
    },
  ];

  const billColumns: DataColumn<BillWithResident>[] = [
    {
      key: 'resident',
      header: 'Resident',
      cell: (b) => (
        <div className="flex flex-col">
          <Text variant="bodyStrong">{b.resident?.name ?? '—'}</Text>
          <Text variant="caption" tone="muted">
            {b.resident?.unit?.flatNumber ?? '—'}
            {b.resident?.unit?.tower ? ` / ${b.resident.unit.tower}` : ''}
          </Text>
        </div>
      ),
    },
    {
      key: 'amount',
      header: 'Amount',
      numeric: true,
      cell: (b) => <Text variant="bodyStrong">{formatINR(b.amount)}</Text>,
    },
    { key: 'due', header: 'Due', cell: (b) => dateLabel(b.dueDate, true) },
    { key: 'paid', header: 'Paid on', cell: (b) => (b.paidAt ? dateLabel(b.paidAt, false) : '—') },
    { key: 'method', header: 'Method', cell: (b) => b.paymentMethod ?? '—' },
    {
      key: 'status',
      header: 'Status',
      cell: (b) => {
        const view = billView(displayStatus(b, now));
        return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
      },
    },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (b) => {
        const actions = billActions(b.status);
        const who = b.resident?.name ?? 'this resident';
        return (
          <div className="flex flex-wrap justify-end gap-2">
            {actions.canUpdate ? (
              <Button
                size="sm"
                tone="outline"
                accessibilityLabel={`Update the status of ${who}'s bill`}
                onPress={() => openStatusModal(b)}
              >
                Update status
              </Button>
            ) : null}
            {actions.canRemind ? (
              <Button
                size="sm"
                tone="ghost"
                disabled={sendReminderMutation.isPending}
                loading={sendReminderMutation.isPending && sendReminderMutation.variables === b.id}
                accessibilityLabel={`Send ${who} a reminder`}
                onPress={() => sendReminderMutation.mutate(b.id)}
              >
                Send reminder
              </Button>
            ) : null}
          </div>
        );
      },
    },
  ];

  let ratioTone = 'bg-tone-danger-ink';
  if (summary.ratio >= 0.8) ratioTone = 'bg-tone-success-ink';
  else if (summary.ratio >= 0.5) ratioTone = 'bg-tone-warning-ink';

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title="Maintenance dues"
        description="Each month's bills, what has been collected, and reminders."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button asChild tone="outline">
              <Link href="/maintenance/reports">Reports</Link>
            </Button>
            <Button
              tone={showGenerateForm ? 'outline' : 'primary'}
              onPress={() => setShowGenerateForm(!showGenerateForm)}
            >
              {showGenerateForm ? 'Cancel' : 'Generate bills'}
            </Button>
          </div>
        }
      />

      {showGenerateForm ? (
        <Card>
          <div className="flex flex-col gap-4">
            <Heading level={2}>Generate bills</Heading>
            <div className="flex flex-wrap items-end gap-3">
              <TextField
                className="w-28"
                label="Year"
                keyboardType="number-pad"
                value={genYear}
                onChangeText={setGenYear}
              />
              <TextField
                className="w-36"
                label="Month (1–12)"
                keyboardType="number-pad"
                value={genMonth}
                onChangeText={setGenMonth}
              />
              <Button
                tone="outline"
                loading={previewBillsMutation.isPending}
                onPress={handlePreview}
              >
                Preview
              </Button>
              <Button
                loading={generateBillsMutation.isPending}
                disabled={!preview || preview.billCount === 0}
                onPress={() => void handleGenerate()}
              >
                Generate
              </Button>
              <Button
                tone="ghost"
                className="ml-auto"
                icon={<Settings2 aria-hidden="true" className="h-4 w-4" />}
                accessibilityLabel={`Maintenance rate: ${rateLabel(rateConfig)}. Change it`}
                onPress={toggleRateForm}
              >
                {rateLabel(rateConfig)}
              </Button>
            </div>
            {!preview ? (
              <Text variant="caption" tone="muted">
                Run a preview first: it shows exactly which bills will be created.
              </Text>
            ) : null}

            {/* Rate card. Without this, generation silently produced ₹0 bills. */}
            {showRateForm && rateDraft ? (
              <div className="flex flex-wrap items-end gap-3 border-t border-border pt-4">
                <Select<MaintenanceRate['mode']>
                  label="Charge by"
                  value={rateDraft.mode}
                  onChange={(mode) => setRateDraft({ ...rateDraft, mode })}
                  options={[
                    { value: 'FLAT', label: 'Flat rate per unit' },
                    { value: 'PER_SQFT', label: 'Rate per sq ft' },
                  ]}
                />
                {rateDraft.mode === 'FLAT' ? (
                  <TextField
                    className="w-44"
                    label="Amount per unit (₹)"
                    keyboardType="number-pad"
                    value={rateDraft.flatRate}
                    onChangeText={(flatRate) => setRateDraft({ ...rateDraft, flatRate })}
                  />
                ) : (
                  <TextField
                    className="w-44"
                    label="Rate per sq ft (₹)"
                    keyboardType="number-pad"
                    value={rateDraft.ratePerSqft}
                    onChangeText={(ratePerSqft) => setRateDraft({ ...rateDraft, ratePerSqft })}
                  />
                )}
                <TextField
                  className="w-36"
                  label="Due day (1–28)"
                  keyboardType="number-pad"
                  value={rateDraft.dueDay}
                  onChangeText={(dueDay) => setRateDraft({ ...rateDraft, dueDay })}
                />
                <Button loading={saveRateMutation.isPending} onPress={() => saveRate(rateDraft)}>
                  Save rate
                </Button>
              </div>
            ) : null}

            {/* Dry run: exactly what will be written, before it is written. */}
            {preview ? (
              <div className="flex flex-col gap-3 border-t border-border pt-4">
                {preview.warnings.map((w) => (
                  <Banner key={w} tone="warning" title={w} />
                ))}
                <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                  <Stat label="Bills to create" value={preview.billCount} />
                  <Stat label="Total value" value={formatINR(preview.totalAmount)} />
                  {preview.totalTravelPauseCredit > 0 ? (
                    <Stat
                      label="Travel-pause credit"
                      value={formatINR(-preview.totalTravelPauseCredit)}
                    />
                  ) : null}
                  <Stat label="Skipped" value={preview.skipped.length} />
                  <Stat label="Period" value={preview.period} />
                </div>
                {preview.lines.length > 0 ? (
                  <div className="max-h-72 overflow-y-auto">
                    <DataTable
                      caption="Bills this run will create"
                      density="compact"
                      columns={previewColumns}
                      rows={preview.lines}
                      rowKey={(l) => l.flatId}
                    />
                  </div>
                ) : null}
                {preview.skipped.length > 0 ? (
                  <details>
                    <summary className="cursor-pointer text-caption text-muted-foreground hover:text-foreground">
                      {preview.skipped.length} unit(s) will be skipped — why?
                    </summary>
                    <ul className="mt-2 flex flex-col gap-1">
                      {preview.skipped.map((sk) => (
                        <li key={sk.flatId}>
                          <Text variant="caption" tone="muted">
                            <span className="font-semibold text-foreground">{sk.flat}</span> —{' '}
                            {SKIP_REASON_LABEL[sk.reason]}
                          </Text>
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </div>
            ) : null}
          </div>
        </Card>
      ) : null}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Stat label="Total billed" value={formatINR(summary.totalAmount)} />
        <Stat label="Collected" value={formatINR(summary.paidAmount)} />
        <Stat label="Pending units" value={summary.pendingCount} />
        <Stat label="Overdue" value={summary.overdueCount} />
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex justify-between">
          <Text variant="label" id="collection-rate">
            Collection rate
          </Text>
          <Text variant="caption" tone="muted">
            {summary.paidCount}/{summary.totalCount} paid
          </Text>
        </div>
        <div
          role="progressbar"
          aria-labelledby="collection-rate"
          aria-valuemin={0}
          aria-valuemax={summary.totalCount}
          aria-valuenow={summary.paidCount}
          className="h-2 w-full rounded-full bg-muted"
        >
          <div
            className={cn(
              'h-2 rounded-full transition-all motion-reduce:transition-none',
              ratioTone,
            )}
            style={{ width: `${summary.ratio * 100}%` }}
          />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1">
            <IconButton
              icon={<ChevronLeft />}
              accessibilityLabel="Previous year"
              tone="ghost"
              onPress={() => setSelectedYear((y) => y - 1)}
            />
            <Text variant="bodyStrong" className="w-12 text-center">
              {selectedYear}
            </Text>
            <IconButton
              icon={<ChevronRight />}
              accessibilityLabel="Next year"
              tone="ghost"
              onPress={() => setSelectedYear((y) => y + 1)}
            />
          </div>
          <ChipGroup<string>
            accessibilityLabel={`Month of ${selectedYear}`}
            value={[String(selectedMonth)]}
            onChange={(v) => {
              if (v[0]) setSelectedMonth(Number(v[0]));
            }}
            options={MONTHS.map((m, i) => ({ value: String(i + 1), label: m }))}
          />
        </div>
        <SegmentedControl<BillTab>
          accessibilityLabel="Status"
          value={statusFilter}
          onChange={setStatusFilter}
          options={BILL_TABS.map((t) => ({ value: t, label: tabLabel(t, summary.overdueCount) }))}
        />
      </div>

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => filtered.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} height={56} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Receipt aria-hidden="true" />,
          title: statusFilter === 'ALL' ? 'No bills for this period' : 'None with this status',
          body:
            statusFilter === 'ALL'
              ? 'Generate bills for the selected month to get started.'
              : 'Choose another status to see the rest.',
        }}
      >
        <DataTable
          caption={`Maintenance bills, ${MONTHS[selectedMonth - 1]} ${selectedYear}`}
          density="compact"
          columns={billColumns}
          rows={filtered}
          rowKey={(b) => b.id}
        />
      </AsyncState>

      <Dialog
        open={statusModalBill !== null}
        onClose={() => setStatusModalBill(null)}
        title="Update bill status"
        description={
          statusModalBill
            ? `${statusModalBill.resident?.name ?? 'Resident'} — ${formatINR(statusModalBill.amount)}`
            : undefined
        }
        footer={
          <div className="flex justify-end gap-3">
            <Button tone="outline" onPress={() => setStatusModalBill(null)}>
              Cancel
            </Button>
            <Button
              loading={updateStatusMutation.isPending}
              onPress={() =>
                statusModalBill &&
                updateStatusMutation.mutate({
                  id: statusModalBill.id,
                  status: newStatus,
                  pm: paymentMethod,
                })
              }
            >
              Save
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2">
            <Text variant="label">New status</Text>
            <SegmentedControl<NewStatus>
              accessibilityLabel="New status"
              value={newStatus}
              onChange={setNewStatus}
              options={[
                { value: 'PAID', label: 'Paid' },
                { value: 'WAIVED', label: 'Waived' },
                { value: 'PENDING', label: 'Pending' },
              ]}
            />
          </div>
          <TextField
            label="Payment method (optional)"
            placeholder="e.g. Cash, UPI, Bank Transfer…"
            value={paymentMethod}
            onChangeText={setPaymentMethod}
          />
        </div>
      </Dialog>
    </div>
  );
}
