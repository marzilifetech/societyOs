'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Users, X, UserPlus, Upload } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { ErrorState } from '@/components/ui/ErrorState';
import { api, downloadAdminFile } from '@/lib/api';
import { cn } from '@/lib/cn';
import { plural } from '@/lib/display';

const STATUS_META: Record<string, { label: string; color: string }> = {
  ACTIVE: { label: 'Active', color: 'bg-green-100 text-green-700' },
  PENDING: { label: 'Pending', color: 'bg-amber-100 text-amber-700' },
  INACTIVE: { label: 'Inactive', color: 'bg-gray-100 text-gray-600' },
  REJECTED: { label: 'Rejected', color: 'bg-red-100 text-red-700' },
};

const DOC_STATUS_META: Record<string, { label: string; color: string }> = {
  PENDING: { label: 'Docs Pending', color: 'bg-gray-100 text-gray-500' },
  UPLOADED: { label: 'Docs Uploaded', color: 'bg-blue-100 text-blue-700' },
  VERIFIED: { label: 'Docs Verified', color: 'bg-green-100 text-green-700' },
};

const BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3000/v1';

async function downloadResidentsCSV() {
  const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
  const res = await fetch(`${BASE_URL}/admin/residents/export`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('Export failed');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'residents.csv';
  a.click();
  URL.revokeObjectURL(url);
}

type TabType = 'All Residents' | 'Pending Approval';
/**
 * `REJECTED` is not part of the default view: once an entry is rejected the
 * person is not a resident and must not appear in the resident list. It is
 * still reachable through the explicit "Rejected" option, which asks the server
 * for those rows — nothing is deleted, it is just not the default.
 */
type StatusFilter = 'All' | 'ACTIVE' | 'PENDING' | 'INACTIVE' | 'REJECTED';

type AdminRoleOption = { id: string; key: string; name: string; description?: string | null };

/** Small pill that turns green when a KYC document is uploaded, gray when not. */
function DocPip({ label, present }: { label: string; present: boolean }) {
  return (
    <span
      data-testid={`doc-pip-${label.toLowerCase()}`}
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium',
        present
          ? 'border border-green-200 bg-green-50 text-green-700'
          : 'border border-gray-200 bg-gray-50 text-gray-400',
      )}
    >
      <span aria-hidden>{present ? '✓' : '·'}</span>
      <span>{label}</span>
    </span>
  );
}

/** What POST /admin/residents/bulk-message reports. */
interface BulkMessageResult {
  recipients: number;
  pushed: number;
  inAppOnly: number;
  failed: number;
  notFound: number;
}

/** "Delivered to 40 phones; 12 will see it in the app." — never a bare "sent to 0". */
function bulkMessageSummary(r: BulkMessageResult): string {
  if (!r.recipients) return 'No active residents to message.';
  const parts = [`Delivered to ${r.pushed} ${r.pushed === 1 ? 'phone' : 'phones'}`];
  if (r.inAppOnly) parts.push(`${r.inAppOnly} will see it in the app`);
  if (r.failed) parts.push(`${r.failed} could not be reached yet`);
  if (r.notFound) parts.push(`${r.notFound} no longer active`);
  return `${parts.join('; ')}.`;
}

export default function ResidentsPage() {
  const qc = useQueryClient();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<TabType>('All Residents');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('All');
  const [rejectTarget, setRejectTarget] = useState<{ id: string; name: string } | null>(null);
  const [adminTarget, setAdminTarget] = useState<{
    userId: string;
    phone: string;
    name: string;
  } | null>(null);
  const [adminRoleKey, setAdminRoleKey] = useState('');
  const [rejectReason, setRejectReason] = useState('');
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkMessage, setBulkMessage] = useState('');
  const [bulkTarget, setBulkTarget] = useState<'ALL' | 'SELECTED'>('ALL');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [exportLoading, setExportLoading] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [addForm, setAddForm] = useState({
    name: '',
    email: '',
    phone: '',
    flatId: '',
    type: 'TENANT' as 'OWNER' | 'TENANT',
    dateOfBirth: '',
  });
  const [showImportModal, setShowImportModal] = useState(false);
  const [importResult, setImportResult] = useState<{
    created: number;
    skipped: number;
    errors: { row: number; reason: string }[];
  } | null>(null);
  const [importPreview, setImportPreview] = useState<{
    valid: unknown[];
    errors: { row: number; reason: string }[];
    created: number;
    skipped: number;
  } | null>(null);
  const [pendingImportCsv, setPendingImportCsv] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const closeImportModal = () => {
    setShowImportModal(false);
    setImportResult(null);
    setImportPreview(null);
    setPendingImportCsv('');
  };

  const bulkMutation = useMutation({
    // 'ALL' is resolved on the server ('ALL_ACTIVE'): building the id list
    // here only covered the residents this page had loaded.
    mutationFn: (residentIds: string[] | null) =>
      api.post<BulkMessageResult>('/admin/residents/bulk-message', {
        target: residentIds ? 'SELECTED' : 'ALL_ACTIVE',
        ...(residentIds ? { residentIds } : {}),
        message: bulkMessage,
        channel: 'PUSH',
      }),
    onSuccess: (data) => {
      toast.success(bulkMessageSummary(data));
      setShowBulkModal(false);
      setBulkMessage('');
      setSelectedIds(new Set());
    },
    onError: (err: any) => toast.error(err?.message ?? 'Failed to send bulk message'),
  });

  const addMutation = useMutation({
    mutationFn: (dto: typeof addForm) => api.post('/admin/residents', dto),
    onSuccess: () => {
      toast.success('Resident created');
      qc.invalidateQueries({ queryKey: ['residents'] });
      setShowAddModal(false);
      setAddForm({ name: '', email: '', phone: '', flatId: '', type: 'TENANT', dateOfBirth: '' });
    },
    onError: (err: any) => toast.error(err?.message ?? 'Failed to create resident'),
  });

  const previewImportMutation = useMutation({
    mutationFn: (csv: string) => api.post<any>('/admin/residents/import/preview', { csv }),
    onSuccess: (data) => setImportPreview(data),
    onError: (err: any) => toast.error(err?.message ?? 'Preview failed'),
  });

  const importMutation = useMutation({
    mutationFn: (csv: string) =>
      api.post<{ created: number; skipped: number; errors: { row: number; reason: string }[] }>(
        '/admin/residents/import',
        { csv },
      ),
    onSuccess: (data) => {
      setImportResult(data);
      setImportPreview(null);
      setPendingImportCsv('');
      qc.invalidateQueries({ queryKey: ['residents'] });
      toast.success(`Import done: ${data.created} created, ${data.skipped} skipped`);
    },
    onError: (err: any) => toast.error(err?.message ?? 'Import failed'),
  });

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const csv = ev.target?.result as string;
      setPendingImportCsv(csv);
      previewImportMutation.mutate(csv);
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function handleBulkSend() {
    if (bulkTarget === 'ALL') {
      bulkMutation.mutate(null);
      return;
    }
    const ids = Array.from(selectedIds);
    if (!ids.length) {
      toast.error('No residents selected');
      return;
    }
    bulkMutation.mutate(ids);
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const {
    data: residents,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['residents', statusFilter === 'REJECTED' ? 'REJECTED' : 'default'],
    queryFn: () =>
      api.get<any[]>(
        statusFilter === 'REJECTED' ? '/admin/residents?status=REJECTED' : '/admin/residents',
      ),
  });

  const {
    data: pendingResidents,
    isLoading: pendingLoading,
    isError: pendingError,
    refetch: refetchPending,
  } = useQuery({
    queryKey: ['residents-pending'],
    queryFn: () => api.get<any[]>('/admin/residents/pending'),
    enabled: activeTab === 'Pending Approval',
  });

  const { data: flats } = useQuery({
    queryKey: ['flats'],
    queryFn: () => api.get<any[]>('/admin/flats').catch(() => []),
    enabled: showAddModal,
  });

  const invalidateBoth = () => {
    qc.invalidateQueries({ queryKey: ['residents'] });
    qc.invalidateQueries({ queryKey: ['residents-pending'] });
  };

  /**
   * Admin roles available to grant. Loaded lazily — only needed once the
   * operator opens the "Make admin" dialog.
   */
  const { data: adminRoles } = useQuery({
    queryKey: ['admin-roles'],
    queryFn: () => api.get<AdminRoleOption[]>('/admin/roles').catch(() => [] as AdminRoleOption[]),
    enabled: !!adminTarget,
    staleTime: 5 * 60_000,
  });

  /**
   * Committee members are residents too.
   *
   * Admin access used to be granted only from Settings > Admins, by typing a
   * phone number — the operator had to leave the person's record, copy their
   * number, and hope they matched it correctly. Granting from the resident row
   * is the same underlying operation (POST /admin/admins upserts by phone) with
   * the identity already resolved.
   */
  const grantAdminMutation = useMutation({
    mutationFn: ({ phone, name, roleKey }: { phone: string; name?: string; roleKey: string }) =>
      api.post('/admin/admins', { phone, name, roleKey, blocks: [] }),
    onSuccess: () => {
      toast.success('Society admin access granted. They keep full resident access.');
      invalidateBoth();
      qc.invalidateQueries({ queryKey: ['admins'] });
      setAdminTarget(null);
    },
    onError: (err: Error) => toast.error(err.message ?? 'Could not grant admin access'),
  });

  const revokeAdminMutation = useMutation({
    mutationFn: async (userId: string) => {
      const admins = await api.get<Array<{ id: string; user: { id: string } }>>('/admin/admins');
      const grant = admins.find((a) => a.user?.id === userId);
      if (!grant) throw new Error('No active admin grant found for this resident');
      return api.delete(`/admin/admins/${grant.id}`);
    },
    onSuccess: () => {
      toast.success('Admin access removed. Their resident account is unaffected.');
      invalidateBoth();
      qc.invalidateQueries({ queryKey: ['admins'] });
    },
    onError: (err: Error) => toast.error(err.message ?? 'Could not remove admin access'),
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) => api.patch(`/admin/residents/${id}/approve`, {}),
    onSuccess: () => {
      toast.success('Resident approved');
      invalidateBoth();
    },
    onError: (err: any) => toast.error(err?.message ?? 'Failed to approve resident'),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      api.patch(`/admin/residents/${id}/reject`, { reason }),
    onSuccess: () => {
      toast.success('Resident rejected');
      invalidateBoth();
      setRejectTarget(null);
      setRejectReason('');
    },
    onError: (err: any) => toast.error(err?.message ?? 'Failed to reject resident'),
  });

  // Close modals on Escape
  useEffect(() => {
    const anyOpen = showBulkModal || !!rejectTarget || showAddModal || showImportModal;
    if (!anyOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showBulkModal) setShowBulkModal(false);
      if (adminTarget) setAdminTarget(null);
      if (rejectTarget) {
        setRejectTarget(null);
        setRejectReason('');
      }
      if (showAddModal) setShowAddModal(false);
      if (showImportModal) closeImportModal();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [showBulkModal, rejectTarget, adminTarget, showAddModal, showImportModal]);

  const pendingCount = residents?.filter((r) => r.status === 'PENDING').length ?? 0;

  const tabFiltered =
    activeTab === 'Pending Approval' ? (pendingResidents ?? []) : (residents ?? []);

  const statusFiltered =
    statusFilter === 'All' ? tabFiltered : tabFiltered.filter((r) => r.status === statusFilter);

  const filtered = statusFiltered.filter(
    (r) =>
      r.name?.toLowerCase().includes(search.toLowerCase()) ||
      r.phone?.includes(search) ||
      (r.unit?.flatNumber ?? r.flat?.number ?? '').toLowerCase().includes(search.toLowerCase()),
  );

  const isTabLoading = activeTab === 'Pending Approval' ? pendingLoading : isLoading;
  const isTabError = activeTab === 'Pending Approval' ? pendingError : isError;
  const refetchTab = activeTab === 'Pending Approval' ? refetchPending : refetch;

  return (
    <div className="p-6 lg:p-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Residents</h1>
          <p className="mt-1 text-sm text-gray-500">{residents?.length ?? 0} total</p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-50"
            disabled={exportLoading}
            onClick={async () => {
              setExportLoading(true);
              try {
                await downloadResidentsCSV();
              } catch {
                toast.error('Export failed');
              } finally {
                setExportLoading(false);
              }
            }}
          >
            {exportLoading ? 'Exporting…' : 'Export CSV'}
          </button>
          <button
            className="flex items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
            onClick={() => {
              setImportResult(null);
              setShowImportModal(true);
            }}
          >
            <Upload className="h-4 w-4" />
            Import CSV
          </button>
          <button
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
            onClick={() => setShowBulkModal(true)}
          >
            Bulk Message
          </button>
          <button
            className="flex items-center gap-1.5 rounded-xl bg-primary-500 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-primary-600"
            onClick={() => setShowAddModal(true)}
          >
            <UserPlus className="h-4 w-4" />
            Add Resident
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="mb-4 flex gap-2">
        {(['All Residents', 'Pending Approval'] as TabType[]).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              'flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
              activeTab === tab
                ? 'border-primary-500 bg-primary-500 text-white'
                : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
            )}
          >
            {tab}
            {tab === 'Pending Approval' && pendingCount > 0 && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-xs font-semibold',
                  activeTab === tab ? 'bg-white text-primary-600' : 'bg-amber-100 text-amber-700',
                )}
              >
                {pendingCount}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <input
          type="text"
          placeholder="Search by name, phone, or flat..."
          className="w-full max-w-sm rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        {activeTab === 'All Residents' && (
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-700 outline-none focus:border-primary-400"
          >
            <option value="All">All Statuses</option>
            <option value="ACTIVE">Active</option>
            <option value="PENDING">Pending</option>
            <option value="INACTIVE">Inactive</option>
            <option value="REJECTED">Rejected (archived)</option>
          </select>
        )}
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        {isTabLoading ? (
          <div className="py-16 text-center text-gray-400">Loading…</div>
        ) : isTabError ? (
          <ErrorState
            onRetry={refetchTab}
            message="Residents couldn't be loaded. Your data is safe — please try again."
          />
        ) : !filtered.length ? (
          <div className="py-16 text-center">
            <Users className="mx-auto mb-3 h-10 w-10 text-gray-300" />
            <p className="text-sm text-gray-500">No residents yet</p>
            <p className="mt-1 text-xs text-gray-400">
              New residents will appear here once they sign up.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  {activeTab === 'All Residents' && <th className="w-8 px-3 py-3" />}
                  {[
                    'Name',
                    'Phone',
                    'Flat',
                    'Tower',
                    'Status',
                    ...(activeTab === 'Pending Approval'
                      ? ['Type', 'Documents', 'Actions']
                      : ['App', 'Joined', 'Admin access']),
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
                {filtered.map((r) => {
                  const meta = STATUS_META[r.status] ?? STATUS_META.PENDING;
                  const flatLabel = r.flat
                    ? `${r.flat.block ?? ''}${r.flat.number ?? ''}`
                    : (r.unit?.flatNumber ?? '—');
                  const towerLabel = r.flat?.block ?? r.unit?.tower ?? '—';
                  const docMeta = DOC_STATUS_META[r.documentsStatus] ?? DOC_STATUS_META.PENDING;
                  const appActivated = !!r.appActivatedAt;

                  return (
                    <tr
                      key={r.id}
                      className="cursor-pointer hover:bg-gray-50"
                      onClick={() => router.push(`/residents/${r.id}`)}
                    >
                      {activeTab === 'All Residents' && (
                        <td className="px-3 py-3" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            className="rounded"
                            checked={selectedIds.has(r.id)}
                            onChange={() => toggleSelect(r.id)}
                          />
                        </td>
                      )}
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-100">
                            <span className="text-xs font-semibold text-primary-600">
                              {r.name
                                ?.split(' ')
                                .map((n: string) => n[0])
                                .join('')
                                .slice(0, 2)
                                .toUpperCase()}
                            </span>
                          </div>
                          <span className="text-sm font-medium text-gray-900">{r.name}</span>
                          {/* A resident can also be a society admin — committee
                            members almost always are. Both capabilities are held
                            at once; neither replaces the other. */}
                          {r.isSocietyAdmin && (
                            <span
                              className="shrink-0 rounded-full bg-indigo-100 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700"
                              title={
                                r.adminRoleName
                                  ? `Society admin — ${r.adminRoleName}`
                                  : 'Society admin'
                              }
                            >
                              {r.adminRoleName ?? 'Admin'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-600">{r.phone}</td>
                      <td className="px-4 py-3 text-sm font-medium text-gray-900">{flatLabel}</td>
                      <td className="px-4 py-3 text-sm text-gray-500">{towerLabel}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn('rounded-full px-2.5 py-1 text-xs font-medium', meta.color)}
                        >
                          {meta.label}
                        </span>
                      </td>
                      {activeTab === 'Pending Approval' ? (
                        <>
                          <td className="px-4 py-3 text-xs capitalize text-gray-500">
                            {r.type?.toLowerCase() ?? '—'}
                          </td>
                          <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                            <div className="flex flex-col gap-1">
                              <span
                                className={cn(
                                  'w-fit rounded-full px-2 py-0.5 text-xs font-medium',
                                  docMeta.color,
                                )}
                              >
                                {docMeta.label}
                              </span>
                              {/* KYC completeness summary — at a glance, which of the
                                three required documents (Aadhaar / PAN / Address) the
                                resident has uploaded. Click "Review" on the detail
                                page to actually see the images. */}
                              <div className="mt-0.5 flex items-center gap-2 text-xs">
                                <DocPip label="Aadhaar" present={!!r.aadhaarUrl} />
                                <DocPip label="PAN" present={!!r.panUrl} />
                                <DocPip label="Address" present={!!r.addressProof} />
                              </div>
                            </div>
                          </td>
                          <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                            <div className="flex gap-2">
                              <button
                                className="rounded-lg bg-green-500 px-3 py-1.5 text-xs text-white transition-colors hover:bg-green-600 disabled:opacity-50"
                                onClick={() => approveMutation.mutate(r.id)}
                                disabled={approveMutation.isPending}
                              >
                                Approve
                              </button>
                              <button
                                className="rounded-lg bg-red-500 px-3 py-1.5 text-xs text-white transition-colors hover:bg-red-600 disabled:opacity-50"
                                onClick={() => {
                                  setRejectTarget({ id: r.id, name: r.name });
                                  setRejectReason('');
                                }}
                                disabled={rejectMutation.isPending}
                              >
                                Reject
                              </button>
                            </div>
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="px-4 py-3">
                            <span
                              className={cn(
                                'rounded-full px-2 py-0.5 text-xs font-medium',
                                appActivated
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : 'bg-gray-100 text-gray-400',
                              )}
                            >
                              {appActivated ? 'App Active' : 'Not Activated'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-gray-400">
                            {r.createdAt
                              ? new Date(r.createdAt).toLocaleDateString('en-IN', {
                                  day: 'numeric',
                                  month: 'short',
                                  year: 'numeric',
                                })
                              : '—'}
                          </td>
                          <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                            {r.isSocietyAdmin ? (
                              <button
                                className="rounded-lg border border-gray-200 px-2.5 py-1 text-xs text-gray-600 transition-colors hover:border-gray-300 disabled:opacity-50"
                                disabled={revokeAdminMutation.isPending}
                                onClick={() => {
                                  if (
                                    !window.confirm(
                                      `Remove society-admin access from ${r.name}? They stay a resident.`,
                                    )
                                  )
                                    return;
                                  revokeAdminMutation.mutate(r.userId);
                                }}
                              >
                                Remove admin
                              </button>
                            ) : (
                              <button
                                className="rounded-lg border border-indigo-200 px-2.5 py-1 text-xs text-indigo-600 transition-colors hover:bg-indigo-50"
                                onClick={() => {
                                  setAdminRoleKey('');
                                  setAdminTarget({
                                    userId: r.userId,
                                    phone: r.phone,
                                    name: r.name,
                                  });
                                }}
                              >
                                Make admin
                              </button>
                            )}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Resident Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          onClick={() => setShowAddModal(false)}
        >
          <div
            className="mx-4 w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">Add Resident</h2>
              <button
                aria-label="Close"
                className="text-gray-400 hover:text-gray-600"
                onClick={() => setShowAddModal(false)}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs text-gray-500">Full Name *</label>
                <input
                  className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
                  placeholder="e.g. Priya Sharma"
                  value={addForm.name}
                  onChange={(e) => setAddForm((f) => ({ ...f, name: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-500">Phone *</label>
                <input
                  className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
                  placeholder="e.g. +919876543210"
                  value={addForm.phone}
                  onChange={(e) => setAddForm((f) => ({ ...f, phone: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-500">Email</label>
                <input
                  type="email"
                  className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
                  placeholder="Optional"
                  value={addForm.email}
                  onChange={(e) => setAddForm((f) => ({ ...f, email: e.target.value }))}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-500">Flat *</label>
                {flats && flats.length > 0 ? (
                  <select
                    className="w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm text-gray-700 outline-none focus:border-primary-400"
                    value={addForm.flatId}
                    onChange={(e) => setAddForm((f) => ({ ...f, flatId: e.target.value }))}
                  >
                    <option value="">Select flat…</option>
                    {flats.map((flat: any) => (
                      <option key={flat.id} value={flat.id}>
                        {flat.block}-{flat.number}
                        {flat.floor ? ` (Floor ${flat.floor})` : ''}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none focus:border-primary-400"
                    placeholder="Flat ID"
                    value={addForm.flatId}
                    onChange={(e) => setAddForm((f) => ({ ...f, flatId: e.target.value }))}
                  />
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-500">Type *</label>
                <select
                  className="w-full rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm text-gray-700 outline-none focus:border-primary-400"
                  value={addForm.type}
                  onChange={(e) =>
                    setAddForm((f) => ({ ...f, type: e.target.value as 'OWNER' | 'TENANT' }))
                  }
                >
                  <option value="TENANT">Tenant</option>
                  <option value="OWNER">Owner</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-500">Date of Birth</label>
                <input
                  type="date"
                  className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm text-gray-700 outline-none focus:border-primary-400"
                  value={addForm.dateOfBirth}
                  max={new Date().toISOString().split('T')[0]}
                  onChange={(e) => setAddForm((f) => ({ ...f, dateOfBirth: e.target.value }))}
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm text-gray-600 transition-colors hover:border-gray-300"
                  onClick={() => setShowAddModal(false)}
                >
                  Cancel
                </button>
                <button
                  className="rounded-xl bg-primary-500 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-600 disabled:opacity-40"
                  disabled={
                    !addForm.name.trim() ||
                    !addForm.phone.trim() ||
                    !addForm.flatId ||
                    addMutation.isPending
                  }
                  onClick={() => addMutation.mutate(addForm)}
                >
                  {addMutation.isPending ? 'Creating…' : 'Create Resident'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Import CSV Modal */}
      {showImportModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          onClick={closeImportModal}
        >
          <div
            className="mx-4 w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">Import Residents CSV</h2>
              <button
                aria-label="Close"
                className="text-gray-400 hover:text-gray-600"
                onClick={closeImportModal}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mb-4 text-xs text-gray-500">
              CSV format:{' '}
              <code className="rounded bg-gray-100 px-1">
                name, phone, email, block, flatNumber, type, dateOfBirth
              </code>
            </p>
            <button
              type="button"
              onClick={() =>
                downloadAdminFile(
                  '/admin/residents/import/template',
                  'residents-import-template.csv',
                ).catch((e: Error) => toast.error(e.message))
              }
              className="mb-3 inline-block text-xs text-primary-600"
            >
              Download template
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,text/csv"
              className="hidden"
              onChange={handleFileChange}
            />
            {importResult ? (
              <div className="space-y-3">
                <div className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm">
                  <p className="font-medium text-green-700">
                    {plural(importResult.created, 'resident')} created, {importResult.skipped}{' '}
                    skipped
                  </p>
                </div>
                {importResult.errors.length > 0 && (
                  <div className="max-h-40 overflow-y-auto rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs">
                    <p className="mb-2 font-medium text-red-700">
                      Errors ({plural(importResult.errors.length, 'row')}):
                    </p>
                    {importResult.errors.map((e, i) => (
                      <p key={i} className="text-red-600">
                        Row {e.row}: {e.reason}
                      </p>
                    ))}
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    className="rounded-xl border border-gray-200 px-4 py-2 text-sm text-gray-600 transition-colors hover:border-gray-300"
                    onClick={() => {
                      setImportResult(null);
                    }}
                  >
                    Import Another
                  </button>
                  <button
                    className="rounded-xl bg-primary-500 px-4 py-2 text-sm text-white transition-colors hover:bg-primary-600"
                    onClick={closeImportModal}
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : importPreview ? (
              <div className="space-y-3">
                <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm">
                  <p className="font-medium text-blue-800">
                    {plural(importPreview.valid?.length ?? 0, 'valid row')},{' '}
                    {plural(importPreview.errors?.length ?? 0, 'error')},{' '}
                    {importPreview.skipped ?? 0} will be skipped
                  </p>
                </div>
                {importPreview.errors?.length > 0 && (
                  <div className="max-h-32 overflow-y-auto rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs">
                    {importPreview.errors.map((e, i) => (
                      <p key={i} className="text-red-600">
                        Row {e.row}: {e.reason}
                      </p>
                    ))}
                  </div>
                )}
                <div className="flex justify-end gap-2">
                  <button
                    className="rounded-xl border border-gray-200 px-4 py-2 text-sm"
                    onClick={() => {
                      setImportPreview(null);
                      setPendingImportCsv('');
                    }}
                  >
                    Back
                  </button>
                  <button
                    className="rounded-xl bg-primary-500 px-4 py-2 text-sm text-white disabled:opacity-50"
                    disabled={importMutation.isPending || !pendingImportCsv}
                    onClick={() => importMutation.mutate(pendingImportCsv)}
                  >
                    {importMutation.isPending ? 'Importing…' : 'Confirm Import'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-4">
                <button
                  className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed border-gray-200 px-6 py-10 transition-colors hover:border-primary-400 hover:bg-primary-50 disabled:opacity-50"
                  disabled={previewImportMutation.isPending}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-6 w-6 text-gray-400" />
                  <span className="text-sm text-gray-500">
                    {previewImportMutation.isPending ? 'Previewing…' : 'Click to select CSV file'}
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bulk Message Modal */}
      {showBulkModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          onClick={() => setShowBulkModal(false)}
        >
          <div
            className="mx-4 w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">Bulk Message</h2>
              <button
                aria-label="Close"
                className="text-gray-400 hover:text-gray-600"
                onClick={() => setShowBulkModal(false)}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs text-gray-500">Send to</label>
                <select
                  className="w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm outline-none"
                  value={bulkTarget}
                  onChange={(e) => setBulkTarget(e.target.value as 'ALL' | 'SELECTED')}
                >
                  <option value="ALL">All Active Residents</option>
                  <option value="SELECTED">Selected Residents ({selectedIds.size})</option>
                </select>
                {bulkTarget === 'SELECTED' && selectedIds.size === 0 && (
                  <p className="mt-1 text-xs text-amber-500">
                    Select residents from the table first (checkboxes).
                  </p>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs text-gray-500">Message</label>
                <textarea
                  className="min-h-[100px] w-full resize-none rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-primary-400"
                  placeholder="Type your message…"
                  value={bulkMessage}
                  onChange={(e) => setBulkMessage(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  className="rounded-xl border border-gray-200 px-4 py-2.5 text-sm text-gray-600 transition-colors hover:border-gray-300"
                  onClick={() => setShowBulkModal(false)}
                >
                  Cancel
                </button>
                <button
                  className="rounded-xl bg-primary-500 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-primary-600 disabled:opacity-40"
                  disabled={
                    !bulkMessage.trim() ||
                    bulkMutation.isPending ||
                    (bulkTarget === 'SELECTED' && selectedIds.size === 0)
                  }
                  onClick={handleBulkSend}
                >
                  {bulkMutation.isPending ? 'Sending…' : 'Send Push'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Grant society-admin access to a resident, keeping both capabilities. */}
      {adminTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          onClick={() => setAdminTarget(null)}
        >
          <div
            className="mx-4 w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-1 text-lg font-semibold text-gray-900">
              Make {adminTarget.name} a society admin
            </h2>
            <p className="mb-4 text-sm text-gray-500">
              They keep their flat, bills, visitors and everything else in the resident app — admin
              access is added alongside it, not instead of it.
            </p>

            <label className="mb-1 block text-xs font-medium text-gray-700">Admin role</label>
            <select
              value={adminRoleKey}
              onChange={(e) => setAdminRoleKey(e.target.value)}
              className="mb-1 w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
            >
              <option value="">Select a role…</option>
              {(adminRoles ?? []).map((role) => (
                <option key={role.id} value={role.key}>
                  {role.name}
                </option>
              ))}
            </select>
            {adminRoleKey && (
              <p className="mb-3 text-xs text-gray-400">
                {adminRoles?.find((r) => r.key === adminRoleKey)?.description ?? ''}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                onClick={() => setAdminTarget(null)}
                className="px-3 py-2 text-sm text-gray-500"
              >
                Cancel
              </button>
              <button
                disabled={!adminRoleKey || grantAdminMutation.isPending}
                onClick={() =>
                  grantAdminMutation.mutate({
                    phone: adminTarget.phone,
                    name: adminTarget.name,
                    roleKey: adminRoleKey,
                  })
                }
                className="rounded-xl bg-primary-500 px-4 py-2 text-sm text-white hover:bg-primary-600 disabled:opacity-50"
              >
                {grantAdminMutation.isPending ? 'Granting…' : 'Grant admin access'}
              </button>
            </div>
          </div>
        </div>
      )}

      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40"
          onClick={() => {
            setRejectTarget(null);
            setRejectReason('');
          }}
        >
          <div
            className="mx-4 w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="mb-1 text-lg font-semibold text-gray-900">Reject Resident</h2>
            <p className="mb-4 text-sm text-gray-500">
              Provide a reason for rejecting{' '}
              <span className="font-medium text-gray-700">{rejectTarget.name}</span>.
            </p>
            <textarea
              className="w-full resize-none rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-red-400"
              rows={4}
              placeholder="Enter rejection reason (min 10 characters)…"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
            />
            {rejectReason.length > 0 && rejectReason.length < 10 && (
              <p className="mt-1 text-xs text-red-500">Reason must be at least 10 characters.</p>
            )}
            <div className="mt-5 flex justify-end gap-3">
              <button
                className="rounded-xl border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
                onClick={() => {
                  setRejectTarget(null);
                  setRejectReason('');
                }}
              >
                Cancel
              </button>
              <button
                className="rounded-xl bg-red-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-red-600 disabled:opacity-50"
                disabled={rejectReason.length < 10 || rejectMutation.isPending}
                onClick={() => rejectMutation.mutate({ id: rejectTarget.id, reason: rejectReason })}
              >
                {rejectMutation.isPending ? 'Rejecting…' : 'Confirm Rejection'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
