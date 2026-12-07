'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Download, HardHat, Plus, Upload } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { toast } from 'sonner';

import { formatINR, resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Badge,
  Button,
  Card,
  ChipGroup,
  DataTable,
  Dialog,
  EmptyState,
  Heading,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import type { LeaveRequest, StaffUser } from '@societyos/api-client';

import { api, downloadAdminFile } from '@/lib/api';
import { dateRange, dayLabel, humanizeEnum, leaveDays, plural } from '@/lib/display';
import { PERMISSIONS } from '@/lib/permissions';
import {
  canReactivate,
  filterLeaves,
  initials,
  LEAVE_FILTERS,
  leaveCounts,
  leaveStatusView,
  loanStatusView,
  staffStanding,
  type LeaveFilter,
} from '@/lib/staff';
import { Can } from '@/lib/useAccess';

// ─── Shapes ──────────────────────────────────────────────────────────────────

type StaffLoan = {
  id: string;
  amount: string | number;
  reason?: string | null;
  status: string;
  createdAt: string;
};

type LeaveWithStaff = LeaveRequest & { staff?: Pick<StaffUser, 'name' | 'role'> };

type StaffDetail = StaffUser & {
  designation?: string;
  department?: string | null;
  categories?: string[];
  joiningDate?: string;
  leavingDate?: string | null;
  salary?: number;
  /**
   * Account state, from User.status. The list omitted it entirely, so
   * "Deactivate" reported success while the row rendered identically —
   * the "shown as completed but it isn't processed" report.
   */
  status?: 'ACTIVE' | 'INACTIVE' | 'PENDING' | 'SUSPENDED' | 'REJECTED';
  isActive?: boolean;
};

type ImportPreview = { valid?: unknown[]; errors?: { row: number; reason: string }[] };
type ImportResult = { created: number; skipped: number };

const LEAVES_KEYS = [['admin-leaves-pending'], ['admin-leaves-all']];

// ─── Loans (payroll data: display and record only) ───────────────────────────

function StaffLoansSection({ staffId }: { staffId: string }) {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ amount: '', reason: '' });
  const [amountError, setAmountError] = useState<string | undefined>();

  const { data: loans, isLoading } = useQuery({
    queryKey: ['admin-staff-loans', staffId],
    queryFn: () => api.get<StaffLoan[]>(`/admin/staff/${staffId}/loans`),
  });

  const createMutation = useMutation({
    mutationFn: (data: { amount: number; reason?: string }) =>
      api.post(`/admin/staff/${staffId}/loans`, data),
    onSuccess: () => {
      toast.success('Loan recorded');
      void qc.invalidateQueries({ queryKey: ['admin-staff-loans', staffId] });
      setShowForm(false);
      setForm({ amount: '', reason: '' });
    },
    onError: (err: Error) => toast.error(err.message || 'Loan not recorded. Please try again.'),
  });

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const amt = parseFloat(form.amount);
    if (!amt || amt <= 0) {
      setAmountError('Enter an amount in rupees, like 5000.');
      return;
    }
    setAmountError(undefined);
    createMutation.mutate({ amount: amt, reason: form.reason || undefined });
  }

  const columns: DataColumn<StaffLoan>[] = [
    { key: 'date', header: 'Date', cell: (l) => dayLabel(l.createdAt) },
    { key: 'amount', header: 'Amount', numeric: true, cell: (l) => formatINR(Number(l.amount)) },
    { key: 'reason', header: 'Reason', cell: (l) => l.reason || '—' },
    {
      key: 'status',
      header: 'Status',
      cell: (l) => {
        const view = loanStatusView(l.status);
        return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
      },
    },
  ];

  return (
    <section aria-label="Loans" className="flex flex-col gap-3 border-t border-border pt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Heading level={3}>Loans{loans?.length ? ` (${loans.length})` : ''}</Heading>
        <Can permission={[PERMISSIONS.STAFF_WRITE, PERMISSIONS.BILLING_WRITE]}>
          <Button size="sm" tone="outline" onPress={() => setShowForm((v) => !v)}>
            {showForm ? 'Cancel' : 'Record a loan'}
          </Button>
        </Can>
      </div>

      {showForm ? (
        <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField
              label="Amount"
              prefix="₹"
              keyboardType="number-pad"
              value={form.amount}
              onChangeText={(t) => setForm((f) => ({ ...f, amount: t }))}
              error={amountError}
            />
            <TextField
              label="Reason (optional)"
              value={form.reason}
              onChangeText={(t) => setForm((f) => ({ ...f, reason: t }))}
            />
          </div>
          <div>
            <Button type="submit" loading={createMutation.isPending}>
              Save loan
            </Button>
          </div>
        </form>
      ) : null}

      {isLoading ? <Skeleton height={64} /> : null}
      {!isLoading && !loans?.length ? <Text tone="muted">No loans recorded.</Text> : null}
      {loans?.length ? (
        <DataTable
          caption="Loans"
          density="compact"
          columns={columns}
          rows={loans}
          rowKey={(l) => l.id}
        />
      ) : null}
    </section>
  );
}

// ─── One person's details ────────────────────────────────────────────────────

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="text-body text-foreground">{children}</dd>
    </div>
  );
}

function StaffDetailsDialog({ person, onClose }: { person: StaffDetail; onClose: () => void }) {
  const { data, isLoading } = useQuery({
    queryKey: ['admin-staff', person.id],
    queryFn: () => api.get<StaffDetail>(`/admin/staff/${person.id}`),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={person.name || 'Staff member'}
      description={person.designation || humanizeEnum(person.role) || undefined}
    >
      {isLoading ? (
        <Skeleton height={96} />
      ) : (
        <div className="flex flex-col gap-5">
          <dl className="grid gap-4 sm:grid-cols-3">
            <Fact label="Categories">
              {data?.categories?.length ? (
                <span className="flex flex-wrap gap-1">
                  {data.categories.map((c) => (
                    <Badge key={c} tone="neutral">
                      {humanizeEnum(c)}
                    </Badge>
                  ))}
                </span>
              ) : (
                '—'
              )}
            </Fact>
            <Fact label="Joined">{dayLabel(data?.joiningDate)}</Fact>
            <Fact label="Monthly salary">
              {data?.salary != null ? formatINR(data.salary) : '—'}
            </Fact>
          </dl>
          {/* Loans are payroll data: roles without billing access got a 403 here. */}
          <Can permission={[PERMISSIONS.STAFF_READ, PERMISSIONS.BILLING_READ]}>
            <StaffLoansSection staffId={person.id} />
          </Can>
        </div>
      )}
    </Dialog>
  );
}

// ─── Import ──────────────────────────────────────────────────────────────────

function ImportDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const fileId = useId();
  const [csv, setCsv] = useState('');
  const [preview, setPreview] = useState<ImportPreview | null>(null);

  const previewMutation = useMutation({
    mutationFn: (text: string) =>
      api.post<ImportPreview>('/admin/staff/import/preview', { csv: text }),
    onSuccess: (data) => setPreview(data),
    onError: (err: Error) => toast.error(err.message || 'The file could not be checked.'),
  });

  const importMutation = useMutation({
    mutationFn: () => api.post<ImportResult>('/admin/staff/import', { csv }),
    onSuccess: (data) => {
      void qc.invalidateQueries({ queryKey: ['admin-staff'] });
      toast.success(
        `Imported ${plural(data.created, 'person', 'people')}, ${data.skipped} skipped`,
      );
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Import failed. Please try again.'),
  });

  const errors = preview?.errors ?? [];

  return (
    <Dialog
      open
      onClose={onClose}
      title="Import staff from a CSV file"
      description="Each row becomes a staff member. Check the file before importing."
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={importMutation.isPending}
            disabled={!csv || previewMutation.isPending}
            onPress={() => importMutation.mutate()}
          >
            Import
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={fileId} className="text-label text-foreground">
            CSV file
          </label>
          <input
            id={fileId}
            type="file"
            accept=".csv,text/csv"
            aria-describedby={`${fileId}-hint`}
            className="text-body text-foreground file:mr-4 file:min-h-12 file:cursor-pointer file:rounded-full file:border-0 file:bg-muted file:px-5 file:font-bold file:text-foreground hover:file:bg-band"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                const text = String(reader.result ?? '');
                setCsv(text);
                setPreview(null);
                previewMutation.mutate(text);
              };
              reader.readAsText(file);
            }}
          />
          <p id={`${fileId}-hint`} className="text-caption text-muted-foreground">
            Columns: name, phone, designation, department, categories, salary.
          </p>
        </div>
        {previewMutation.isPending ? <Skeleton height={48} /> : null}
        {preview ? (
          <Card variant="tinted" tint={errors.length ? 'warning' : 'success'} padding="sm">
            <div className="flex flex-col gap-1" aria-live="polite">
              <Text variant="bodyStrong">
                {plural(preview.valid?.length ?? 0, 'row')} ready, {plural(errors.length, 'error')}
              </Text>
              {errors.length ? (
                <ul className="flex max-h-40 flex-col gap-0.5 overflow-y-auto">
                  {errors.map((e) => (
                    <li key={e.row} className="text-caption text-tone-danger-ink">
                      Row {e.row}: {e.reason}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </Card>
        ) : null}
      </div>
    </Dialog>
  );
}

// ─── Leave requests ──────────────────────────────────────────────────────────

function LeaveCard({
  leave,
  onDecide,
  deciding,
}: {
  leave: LeaveWithStaff;
  onDecide: (leave: LeaveWithStaff, action: 'approve' | 'reject') => void;
  deciding: boolean;
}) {
  const days = leaveDays(leave.fromDate, leave.toDate);
  const status = leaveStatusView(leave.status);
  const who = leave.staff?.name ?? 'Unknown staff member';
  const pending = leave.status === 'PENDING';

  return (
    <Card variant={pending ? 'tinted' : 'flat'} tint="progress" padding="sm">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Text variant="bodyStrong">
              {who} — {humanizeEnum(leave.leaveType)} leave
            </Text>
            <StatusChip tone={status.tone}>{status.label}</StatusChip>
            {leave.staff?.role ? (
              <Badge tone="neutral">{humanizeEnum(leave.staff.role)}</Badge>
            ) : null}
            {days != null ? <Badge tone="neutral">{plural(days, 'day')}</Badge> : null}
          </div>
          <Text variant="caption" tone="muted">
            {dateRange(leave.fromDate, leave.toDate)}
          </Text>
          {leave.reason ? <Text variant="caption">{leave.reason}</Text> : null}
          {leave.adminNote ? (
            <Text variant="caption" tone="muted">
              Note: {leave.adminNote}
            </Text>
          ) : null}
        </div>
        {pending ? (
          <div className="flex shrink-0 gap-2">
            <Button
              size="sm"
              disabled={deciding}
              accessibilityLabel={`Approve ${who}’s leave`}
              onPress={() => onDecide(leave, 'approve')}
            >
              Approve
            </Button>
            <Button
              size="sm"
              tone="destructive"
              disabled={deciding}
              accessibilityLabel={`Reject ${who}’s leave`}
              onPress={() => onDecide(leave, 'reject')}
            >
              Reject
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

// ─── The page ────────────────────────────────────────────────────────────────

export default function StaffPage() {
  const [confirm, confirmDialog] = useConfirm();
  const router = useRouter();
  const qc = useQueryClient();
  const [leaveTab, setLeaveTab] = useState<LeaveFilter>('All');
  const [detailsFor, setDetailsFor] = useState<StaffDetail | null>(null);
  const [importing, setImporting] = useState(false);

  const query = useQuery({
    queryKey: ['admin-staff'],
    queryFn: () => api.get<StaffDetail[]>('/admin/staff'),
  });

  const { data: allLeaves = [] } = useQuery({
    queryKey: ['admin-leaves-all'],
    queryFn: () => api.get<LeaveWithStaff[]>('/admin/leaves'),
  });

  const invalidateLeaves = () =>
    LEAVES_KEYS.forEach((queryKey) => void qc.invalidateQueries({ queryKey }));

  const leaveAction = useMutation({
    mutationFn: ({ id, action }: { id: string; action: 'approve' | 'reject' }) =>
      api.patch(`/admin/leaves/${id}/${action}`, {}),
    onSuccess: (_, { action }) => {
      invalidateLeaves();
      toast.success(action === 'approve' ? 'Leave approved.' : 'Leave rejected.');
    },
    onError: (err: Error & { code?: string }) => {
      if (err.code === 'LEAVE_ALREADY_DECIDED') {
        toast.error(`${err.message} Refresh the page if the list looks out of date.`);
        invalidateLeaves();
        return;
      }
      toast.error(err.code ? `${err.message} (${err.code})` : err.message);
    },
  });

  const deactivate = useMutation({
    mutationFn: (id: string) =>
      api.patch<{ alreadyInactive?: boolean }>(`/admin/staff/${id}/deactivate`, {}),
    onSuccess: (data) => {
      // Only claim success for something that actually changed. This toast used
      // to fire unconditionally while the row rendered identically, because the
      // list carried no account status at all.
      toast.success(
        data?.alreadyInactive
          ? 'This staff member was already deactivated.'
          : 'Staff member deactivated. They can no longer sign in.',
      );
      void qc.invalidateQueries({ queryKey: ['admin-staff'] });
    },
    onError: (err: Error) => toast.error(err.message || 'Not deactivated. Please try again.'),
  });

  const reactivate = useMutation({
    mutationFn: (id: string) => api.patch(`/admin/staff/${id}/reactivate`, {}),
    onSuccess: () => {
      toast.success('Staff member reactivated. They can sign in again.');
      void qc.invalidateQueries({ queryKey: ['admin-staff'] });
    },
    onError: (err: Error) => toast.error(err.message || 'Not reactivated. Please try again.'),
  });

  async function decideLeave(leave: LeaveWithStaff, action: 'approve' | 'reject') {
    if (
      action === 'reject' &&
      !(await confirm({
        title: `Reject ${leave.staff?.name ?? 'this'} leave request?`,
        body: `${humanizeEnum(leave.leaveType)} leave, ${dateRange(leave.fromDate, leave.toDate)}.`,
        confirmLabel: 'Reject leave',
        destructive: true,
      }))
    ) {
      return;
    }
    leaveAction.mutate({ id: leave.id, action });
  }

  async function confirmDeactivate(s: StaffDetail) {
    const ok = await confirm({
      title: `Deactivate ${s.name ?? 'this staff member'}?`,
      body: 'They will not be able to sign in to the staff app until reactivated.',
      confirmLabel: 'Deactivate',
      destructive: true,
    });
    if (ok) deactivate.mutate(s.id);
  }

  const counts = leaveCounts(allLeaves);
  const leaves = filterLeaves(allLeaves, leaveTab);
  const staff = query.data ?? [];

  const columns: DataColumn<StaffDetail>[] = [
    {
      key: 'name',
      header: 'Name',
      cell: (s) => {
        const standing = staffStanding(s);
        return (
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-label text-foreground"
            >
              {initials(s.name)}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <Text variant="bodyStrong">{s.name}</Text>
              {standing ? <Badge tone={standing.tone}>{standing.label}</Badge> : null}
            </div>
          </div>
        );
      },
    },
    { key: 'phone', header: 'Phone', cell: (s) => s.phone },
    { key: 'role', header: 'Role', cell: (s) => s.designation || humanizeEnum(s.role) },
    {
      key: 'department',
      header: 'Department',
      cell: (s) => {
        const dept = s.department ? [s.department] : (s.categories ?? []);
        if (!dept.length) return '—';
        return (
          <span className="flex flex-wrap gap-1">
            {dept.map((d) => (
              <Badge key={d} tone="neutral">
                {humanizeEnum(d)}
              </Badge>
            ))}
          </span>
        );
      },
    },
    {
      key: 'joined',
      header: 'Joined',
      cell: (s) => (s.joiningDate ? dayLabel(s.joiningDate) : '—'),
    },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (s) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            size="sm"
            tone="ghost"
            accessibilityLabel={`Details for ${s.name}`}
            onPress={() => setDetailsFor(s)}
          >
            Details
          </Button>
          {canReactivate(s) ? (
            <Button
              size="sm"
              tone="outline"
              loading={reactivate.isPending && reactivate.variables === s.id}
              accessibilityLabel={`Reactivate ${s.name}`}
              onPress={() => reactivate.mutate(s.id)}
            >
              Reactivate
            </Button>
          ) : (
            <Button
              size="sm"
              tone="destructive"
              loading={deactivate.isPending && deactivate.variables === s.id}
              accessibilityLabel={`Deactivate ${s.name}`}
              onPress={() => void confirmDeactivate(s)}
            >
              Deactivate
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-6 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title="Staff"
        description={query.data ? plural(staff.length, 'staff member') : 'Everyone who works here.'}
        actions={
          <>
            <Button asChild>
              <Link href="/staff/add">
                <Plus aria-hidden="true" className="size-5" />
                Add staff
              </Link>
            </Button>
            <Button tone="outline" icon={<Upload />} onPress={() => setImporting(true)}>
              Import CSV
            </Button>
            <Button
              tone="ghost"
              icon={<Download />}
              onPress={() =>
                void downloadAdminFile(
                  '/admin/staff/import/template',
                  'staff-import-template.csv',
                ).catch((e: Error) => toast.error(e.message))
              }
            >
              CSV template
            </Button>
          </>
        }
      />

      <section aria-labelledby="leave-heading" className="flex flex-col gap-4">
        <Heading level={2} id="leave-heading">
          Leave requests
        </Heading>
        <ChipGroup<LeaveFilter>
          accessibilityLabel="Show leave requests"
          value={[leaveTab]}
          onChange={(v) => setLeaveTab(v[0] ?? 'All')}
          options={LEAVE_FILTERS.map((tab) => ({
            value: tab,
            label: `${tab === 'All' ? 'All' : leaveStatusView(tab).label} (${counts[tab]})`,
          }))}
        />
        {leaves.length ? (
          <div className="flex flex-col gap-3">
            {leaves.map((leave) => (
              <LeaveCard
                key={leave.id}
                leave={leave}
                deciding={leaveAction.isPending && leaveAction.variables?.id === leave.id}
                onDecide={(l, action) => void decideLeave(l, action)}
              />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={<CalendarDays aria-hidden="true" />}
            title={leaveTab === 'All' ? 'No leave requests' : 'None with this status'}
            body={
              leaveTab === 'All'
                ? 'Leave staff ask for in the staff app will appear here.'
                : 'Choose another status to see the rest.'
            }
          />
        )}
      </section>

      <section aria-labelledby="staff-heading" className="flex flex-col gap-4">
        <Heading level={2} id="staff-heading">
          Team
        </Heading>
        <AsyncState
          state={resolveAsyncState(query)}
          loading={
            <div className="flex flex-col gap-3">
              {[1, 2, 3].map((i) => (
                <Skeleton key={i} height={64} />
              ))}
            </div>
          }
          onRetry={() => void query.refetch()}
          empty={{
            icon: <HardHat aria-hidden="true" />,
            title: 'No staff yet',
            body: 'Add guards, housekeeping and maintenance staff so they can sign in to the staff app.',
            action: { label: 'Add staff', onPress: () => router.push('/staff/add') },
          }}
        >
          <DataTable
            caption="Staff"
            density="compact"
            columns={columns}
            rows={staff}
            rowKey={(s) => s.id}
          />
        </AsyncState>
      </section>

      {detailsFor ? (
        <StaffDetailsDialog person={detailsFor} onClose={() => setDetailsFor(null)} />
      ) : null}
      {importing ? <ImportDialog onClose={() => setImporting(false)} /> : null}
    </div>
  );
}
