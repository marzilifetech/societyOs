'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Receipt, ChevronLeft, ChevronRight, X, AlertTriangle, Settings2 } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';

import type { MaintenanceBill } from '@societyos/api-client';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';

/** Society maintenance rate card (GET/PUT /admin/maintenance/rate-config). */
type MaintenanceRate = {
  mode: 'FLAT' | 'PER_SQFT';
  flatRate: number;
  ratePerSqft: number;
  dueDay: number;
  overrides: Record<string, number>;
};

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

const SKIP_REASON_LABEL: Record<BillPreview['skipped'][number]['reason'], string> = {
  already_billed: 'Already billed for this period',
  no_resident: 'No resident on record',
  missing_area: 'No area on record (needed for per-sqft)',
};

type MaintenanceRemindResult = {
  sent: boolean;
  billId?: string;
  reason?: string;
  channel?: string;
  note?: string;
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

const STATUS_META = {
  PENDING: { label: 'Pending', color: 'bg-blue-100 text-blue-700' },
  PAID: { label: 'Paid', color: 'bg-green-100 text-green-700' },
  OVERDUE: { label: 'Overdue', color: 'bg-red-100 text-red-700' },
  PARTIAL: { label: 'Partial', color: 'bg-amber-100 text-amber-700' },
  WAIVED: { label: 'Waived', color: 'bg-purple-100 text-purple-700' },
} as const;

type BillWithResident = MaintenanceBill & {
  resident?: { name: string; unit?: { flatNumber: string; tower?: string } };
  paymentMethod?: string | null;
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

type StatusTab = 'ALL' | 'PENDING' | 'PAID' | 'OVERDUE' | 'WAIVED';

export default function MaintenancePage() {
  const qc = useQueryClient();
  const currentDate = new Date();
  const [selectedYear, setSelectedYear] = useState(currentDate.getFullYear());
  const [selectedMonth, setSelectedMonth] = useState(currentDate.getMonth() + 1);
  const [statusFilter, setStatusFilter] = useState<StatusTab>('ALL');
  const [showGenerateForm, setShowGenerateForm] = useState(false);
  const [genYear, setGenYear] = useState(String(currentDate.getFullYear()));
  const [genMonth, setGenMonth] = useState(String(currentDate.getMonth() + 1));
  const [genMessage, setGenMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null,
  );
  const [preview, setPreview] = useState<BillPreview | null>(null);
  const [showRateForm, setShowRateForm] = useState(false);
  const [rateDraft, setRateDraft] = useState<MaintenanceRate | null>(null);

  // Update status modal
  const [statusModalBill, setStatusModalBill] = useState<BillWithResident | null>(null);
  const [newStatus, setNewStatus] = useState<'PENDING' | 'PAID' | 'WAIVED'>('PAID');
  const [paymentMethod, setPaymentMethod] = useState('');

  const {
    data: bills,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['admin-maintenance', selectedYear, selectedMonth],
    queryFn: () =>
      api.get<BillWithResident[]>(
        `/admin/maintenance/bills?year=${selectedYear}&month=${selectedMonth}`,
      ),
  });

  const sendReminderMutation = useMutation({
    mutationFn: async (id: string) => {
      const raw = await api.post<unknown>(`/admin/maintenance/bills/${id}/remind`, {});
      return unwrapEnvelopeData<MaintenanceRemindResult>(raw);
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ['admin-maintenance'] });
      if (!data.sent) {
        const detail =
          data.note ??
          (data.reason === 'already_paid'
            ? 'This bill is already paid — no reminder was sent.'
            : data.reason
              ? `Reminder was not sent (${data.reason}).`
              : 'Reminder could not be sent.');
        toast.error(detail);
        return;
      }
      if (data.reason === 'queued_quiet_hours') {
        toast.success(data.note ?? 'Reminder queued; it will be delivered after quiet hours.');
        return;
      }
      toast.success('Reminder sent.');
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
      api.post('/admin/maintenance/bills/generate', { year, month }),
    onSuccess: (data: any) => {
      qc.invalidateQueries({ queryKey: ['admin-maintenance'] });
      toast.success(
        `Generated ${data?.created ?? 0} bill(s)${
          data?.totalAmount
            ? ` totalling ₹${Number(data.totalAmount).toLocaleString('en-IN')}.`
            : '.'
        }`,
      );
      setShowGenerateForm(false);
      setGenMessage(null);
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

  function handleGenerate() {
    if (!preview) {
      handlePreview();
      return;
    }
    if (preview.billCount === 0) {
      toast.error('Nothing to generate for this period.');
      return;
    }
    const total = `₹${preview.totalAmount.toLocaleString('en-IN')}`;
    if (
      !window.confirm(
        `Generate ${preview.billCount} bill(s) totalling ${total} for ${preview.period}?\n\n` +
          'This cannot be undone.',
      )
    )
      return;
    const [y, m] = preview.period.split('-').map(Number);
    generateBillsMutation.mutate({ year: y, month: m });
  }

  function openStatusModal(bill: BillWithResident) {
    setStatusModalBill(bill);
    setNewStatus('PAID');
    setPaymentMethod(bill.paymentMethod ?? '');
  }

  const now = new Date();

  const filtered = (bills ?? []).filter((b) => {
    if (statusFilter === 'OVERDUE') {
      return b.status === 'PENDING' && new Date(b.dueDate) < now;
    }
    return statusFilter === 'ALL' || b.status === statusFilter;
  });

  const totalAmount = bills?.reduce((sum, b) => sum + b.amount, 0) ?? 0;
  const paidAmount =
    bills?.filter((b) => b.status === 'PAID').reduce((sum, b) => sum + b.amount, 0) ?? 0;
  const pendingCount = bills?.filter((b) => b.status !== 'PAID').length ?? 0;
  const overdueCount =
    bills?.filter((b) => b.status === 'PENDING' && new Date(b.dueDate) < now).length ?? 0;

  const paidCount = bills?.filter((b) => b.status === 'PAID').length ?? 0;
  const totalCount = bills?.length ?? 0;
  const ratio = totalCount > 0 ? paidCount / totalCount : 0;

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6 flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">Maintenance Dues</h1>
        <div className="flex items-center gap-2">
          <Link
            href="/maintenance/reports"
            className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50"
          >
            Reports
          </Link>
          <button
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-600"
            onClick={() => {
              setShowGenerateForm(!showGenerateForm);
              setGenMessage(null);
            }}
          >
            {showGenerateForm ? (
              <>
                <X className="h-4 w-4" /> Cancel
              </>
            ) : (
              'Generate Bills'
            )}
          </button>
        </div>
      </div>

      {/* Generate Bills form */}
      {showGenerateForm && (
        <div className="mb-6 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <h2 className="mb-4 font-semibold text-gray-900">Generate Bills</h2>
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-xs text-gray-500">Year</label>
              <input
                type="number"
                className="w-24 rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
                value={genYear}
                onChange={(e) => setGenYear(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs text-gray-500">Month (1–12)</label>
              <input
                type="number"
                min={1}
                max={12}
                className="w-20 rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
                value={genMonth}
                onChange={(e) => setGenMonth(e.target.value)}
              />
            </div>
            <button
              className="rounded-xl border border-gray-200 px-5 py-2 text-sm font-semibold text-gray-700 transition-colors hover:border-gray-300 disabled:opacity-40"
              disabled={previewBillsMutation.isPending}
              onClick={handlePreview}
            >
              {previewBillsMutation.isPending ? 'Checking…' : 'Preview'}
            </button>
            <button
              className="rounded-xl bg-primary-500 px-5 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-600 disabled:opacity-40"
              disabled={generateBillsMutation.isPending || !preview || preview.billCount === 0}
              onClick={handleGenerate}
              title={!preview ? 'Run a preview first' : undefined}
            >
              {generateBillsMutation.isPending ? 'Generating…' : 'Generate'}
            </button>
            <button
              className="ml-auto inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-700"
              onClick={() => {
                setRateDraft(rateConfig ?? null);
                setShowRateForm((v) => !v);
              }}
            >
              <Settings2 className="h-4 w-4" />
              {rateConfig
                ? rateConfig.mode === 'FLAT'
                  ? `₹${rateConfig.flatRate.toLocaleString('en-IN')} / unit`
                  : `₹${rateConfig.ratePerSqft} / sqft`
                : 'Set rate'}
            </button>
          </div>

          {/* Rate card. Without this, generation silently produced ₹0 bills. */}
          {showRateForm && rateDraft && (
            <div className="mt-4 border-t border-gray-100 pt-4">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="mb-1 block text-xs text-gray-500">Charge by</label>
                  <select
                    className="rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
                    value={rateDraft.mode}
                    onChange={(e) =>
                      setRateDraft({
                        ...rateDraft,
                        mode: e.target.value as MaintenanceRate['mode'],
                      })
                    }
                  >
                    <option value="FLAT">Flat rate per unit</option>
                    <option value="PER_SQFT">Rate per sq ft</option>
                  </select>
                </div>
                {rateDraft.mode === 'FLAT' ? (
                  <div>
                    <label className="mb-1 block text-xs text-gray-500">Amount per unit (₹)</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      className="w-32 rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
                      value={rateDraft.flatRate}
                      onChange={(e) =>
                        setRateDraft({ ...rateDraft, flatRate: Number(e.target.value) })
                      }
                    />
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block text-xs text-gray-500">Rate per sq ft (₹)</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      className="w-32 rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
                      value={rateDraft.ratePerSqft}
                      onChange={(e) =>
                        setRateDraft({ ...rateDraft, ratePerSqft: Number(e.target.value) })
                      }
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-xs text-gray-500">Due day (1–28)</label>
                  <input
                    type="number"
                    min={1}
                    max={28}
                    className="w-24 rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
                    value={rateDraft.dueDay}
                    onChange={(e) => setRateDraft({ ...rateDraft, dueDay: Number(e.target.value) })}
                  />
                </div>
                <button
                  className="rounded-xl bg-gray-900 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
                  disabled={saveRateMutation.isPending}
                  onClick={() => saveRateMutation.mutate(rateDraft)}
                >
                  {saveRateMutation.isPending ? 'Saving…' : 'Save rate'}
                </button>
              </div>
            </div>
          )}

          {/* Dry run: exactly what will be written, before it is written. */}
          {preview && (
            <div className="mt-4 border-t border-gray-100 pt-4">
              {preview.warnings.map((w) => (
                <div
                  key={w}
                  className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{w}</span>
                </div>
              ))}

              <div className="mb-3 flex flex-wrap items-center gap-6">
                <div>
                  <p className="text-xs text-gray-500">Bills to create</p>
                  <p className="text-xl font-bold text-gray-900">{preview.billCount}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Total value</p>
                  <p className="text-xl font-bold text-gray-900">
                    ₹{preview.totalAmount.toLocaleString('en-IN')}
                  </p>
                </div>
                {preview.totalTravelPauseCredit > 0 && (
                  <div>
                    <p className="text-xs text-gray-500">Travel-pause credit</p>
                    <p className="text-xl font-bold text-green-600">
                      −₹{preview.totalTravelPauseCredit.toLocaleString('en-IN')}
                    </p>
                  </div>
                )}
                <div>
                  <p className="text-xs text-gray-500">Skipped</p>
                  <p className="text-xl font-bold text-gray-500">{preview.skipped.length}</p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Period</p>
                  <p className="text-xl font-bold text-gray-900">{preview.period}</p>
                </div>
              </div>

              {preview.lines.length > 0 && (
                <div className="max-h-56 overflow-y-auto rounded-xl border border-gray-100">
                  <table className="w-full text-sm">
                    <thead className="sticky top-0 bg-gray-50">
                      <tr>
                        {['Unit', 'Billed to', 'Base', 'Credit', 'Total'].map((h) => (
                          <th
                            key={h}
                            className="px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-gray-500"
                          >
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {preview.lines.map((line) => (
                        <tr key={line.flatId}>
                          <td className="px-3 py-2 font-medium text-gray-900">{line.flat}</td>
                          <td className="px-3 py-2 text-gray-600">{line.residentName ?? '—'}</td>
                          <td className="px-3 py-2 text-gray-600">
                            ₹{line.base.toLocaleString('en-IN')}
                          </td>
                          <td className="px-3 py-2 text-green-600">
                            {line.travelPauseCredit
                              ? `−₹${line.travelPauseCredit.toLocaleString('en-IN')}`
                              : '—'}
                          </td>
                          <td className="px-3 py-2 font-semibold text-gray-900">
                            ₹{line.total.toLocaleString('en-IN')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {preview.skipped.length > 0 && (
                <details className="mt-3">
                  <summary className="cursor-pointer text-xs text-gray-500 hover:text-gray-700">
                    {preview.skipped.length} unit(s) will be skipped — why?
                  </summary>
                  <ul className="mt-2 space-y-1">
                    {preview.skipped.map((sk) => (
                      <li key={sk.flatId} className="text-xs text-gray-500">
                        <span className="font-medium text-gray-700">{sk.flat}</span> —{' '}
                        {SKIP_REASON_LABEL[sk.reason]}
                      </li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
          )}
        </div>
      )}

      {genMessage && (
        <div
          className={cn(
            'mb-4 rounded-xl px-4 py-3 text-sm',
            genMessage.type === 'success'
              ? 'border border-green-200 bg-green-50 text-green-700'
              : 'border border-red-200 bg-red-50 text-red-700',
          )}
        >
          {genMessage.text}
        </div>
      )}

      {/* Summary cards */}
      <div className="mb-6 grid grid-cols-4 gap-4">
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="mb-1 text-sm text-gray-500">Total Billed</p>
          <p className="text-2xl font-bold text-gray-900">₹{totalAmount.toLocaleString('en-IN')}</p>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="mb-1 text-sm text-gray-500">Collected</p>
          <p className="text-2xl font-bold text-green-600">₹{paidAmount.toLocaleString('en-IN')}</p>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="mb-1 text-sm text-gray-500">Pending Units</p>
          <p className="text-2xl font-bold text-amber-600">{pendingCount}</p>
        </div>
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <p className="mb-1 text-sm text-gray-500">Overdue</p>
          <p className="text-2xl font-bold text-red-600">{overdueCount}</p>
        </div>
      </div>

      {/* Collection progress */}
      <div className="mb-4">
        <div className="mb-1 flex justify-between text-sm text-gray-600">
          <span>Collection Rate</span>
          <span>
            {paidCount}/{totalCount} paid
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-gray-100">
          <div
            className={cn(
              'h-2 rounded-full transition-all',
              ratio >= 0.8 ? 'bg-green-500' : ratio >= 0.5 ? 'bg-amber-500' : 'bg-red-500',
            )}
            style={{ width: `${ratio * 100}%` }}
          />
        </div>
      </div>

      {/* Filters */}
      <div className="mb-6 flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <button
            className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"
            onClick={() => setSelectedYear((y) => y - 1)}
            aria-label="Previous year"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="w-12 text-center text-sm font-medium text-gray-700">{selectedYear}</span>
          <button
            className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100"
            onClick={() => setSelectedYear((y) => y + 1)}
            aria-label="Next year"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <div className="flex flex-wrap gap-1">
          {MONTHS.map((m, i) => (
            <button
              key={m}
              onClick={() => setSelectedMonth(i + 1)}
              className={cn(
                'rounded-lg px-3 py-1 text-sm font-medium transition-colors',
                selectedMonth === i + 1
                  ? 'bg-primary-500 text-white'
                  : 'border border-gray-200 bg-white text-gray-600 hover:border-gray-300',
              )}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap gap-2">
          {(['ALL', 'PENDING', 'OVERDUE', 'PAID', 'WAIVED'] as const).map((s) => (
            <button
              key={s}
              onClick={() => setStatusFilter(s)}
              className={cn(
                'rounded-full border px-3 py-1 text-sm font-medium transition-colors',
                statusFilter === s
                  ? 'border-primary-500 bg-primary-500 text-white'
                  : 'border-gray-200 bg-white text-gray-600',
              )}
            >
              {s === 'ALL'
                ? 'All'
                : s === 'OVERDUE'
                  ? `Overdue${overdueCount > 0 ? ` (${overdueCount})` : ''}`
                  : ((STATUS_META as any)[s]?.label ?? s)}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        {isLoading ? (
          <div className="py-16 text-center text-gray-400">Loading…</div>
        ) : isError ? (
          <div className="p-6">
            <ErrorState
              onRetry={refetch}
              message="Maintenance bills couldn't be loaded. Your data is safe — please try again."
            />
          </div>
        ) : !filtered.length ? (
          <div className="flex flex-col items-center py-16 text-center">
            <Receipt className="mb-3 h-10 w-10 text-gray-300" />
            <p className="font-medium text-gray-500">No bills for this period</p>
            <p className="mt-1 text-sm text-gray-400">
              Generate bills for the selected month to get started.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  {[
                    'Resident',
                    'Flat',
                    'Amount',
                    'Due Date',
                    'Paid On',
                    'Method',
                    'Status',
                    'Actions',
                  ].map((h) => (
                    <th
                      key={h}
                      className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map((b) => {
                  const isActuallyOverdue = b.status === 'PENDING' && new Date(b.dueDate) < now;
                  const displayStatus = isActuallyOverdue ? 'OVERDUE' : b.status;
                  const meta = (STATUS_META as any)[displayStatus] ?? STATUS_META.PENDING;
                  return (
                    <tr
                      key={b.id}
                      className={cn(
                        'hover:bg-gray-50',
                        isActuallyOverdue && 'border-l-4 border-red-400',
                      )}
                    >
                      <td className="px-4 py-3 text-sm font-medium text-gray-900">
                        {b.resident?.name ?? '—'}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">
                        {b.resident?.unit?.flatNumber ?? '—'}
                        {b.resident?.unit?.tower ? ` / ${b.resident.unit.tower}` : ''}
                      </td>
                      <td className="px-4 py-3 text-sm font-semibold text-gray-900">
                        ₹{b.amount.toLocaleString('en-IN')}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-500">
                        {new Date(b.dueDate).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-400">
                        {b.paidAt
                          ? new Date(b.paidAt).toLocaleDateString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                            })
                          : '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-500">{b.paymentMethod ?? '—'}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn('rounded-full px-2.5 py-1 text-xs font-medium', meta.color)}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          {b.status !== 'PAID' && b.status !== 'WAIVED' && (
                            <button
                              className="rounded-lg border border-primary-200 bg-primary-50 px-2.5 py-1 text-xs font-medium text-primary-700 transition-colors hover:bg-primary-100"
                              onClick={() => openStatusModal(b)}
                            >
                              Update Status
                            </button>
                          )}
                          {b.status !== 'PAID' && (
                            <button
                              className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs text-gray-700 transition-colors hover:bg-gray-200 disabled:opacity-50"
                              disabled={sendReminderMutation.isPending}
                              onClick={() => sendReminderMutation.mutate(b.id)}
                            >
                              Send Reminder
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Update Status Modal */}
      {statusModalBill && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={() => setStatusModalBill(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-1 text-lg font-semibold text-gray-900">Update Bill Status</h2>
            <p className="mb-4 text-sm text-gray-500">
              {statusModalBill.resident?.name ?? 'Resident'} — ₹
              {statusModalBill.amount.toLocaleString('en-IN')}
            </p>
            <div className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-gray-500">
                  New Status
                </label>
                <div className="flex gap-2">
                  {(['PAID', 'WAIVED', 'PENDING'] as const).map((s) => (
                    <button
                      key={s}
                      onClick={() => setNewStatus(s)}
                      className={cn(
                        'rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors',
                        newStatus === s
                          ? 'border-primary-500 bg-primary-500 text-white'
                          : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
                      )}
                    >
                      {s === 'PAID' ? 'Paid' : s === 'WAIVED' ? 'Waived' : 'Pending'}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-gray-500">
                  Payment Method <span className="font-normal text-gray-400">(optional)</span>
                </label>
                <input
                  type="text"
                  className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
                  placeholder="e.g. Cash, UPI, Bank Transfer…"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
                onClick={() => setStatusModalBill(null)}
              >
                Cancel
              </button>
              <button
                className="rounded-xl bg-primary-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-700 disabled:opacity-50"
                disabled={updateStatusMutation.isPending}
                onClick={() =>
                  updateStatusMutation.mutate({
                    id: statusModalBill.id,
                    status: newStatus,
                    pm: paymentMethod,
                  })
                }
              >
                {updateStatusMutation.isPending ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
