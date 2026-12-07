'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Trash2, Star } from 'lucide-react';
import Link from 'next/link';
import { useState, useRef, useId } from 'react';
import { toast } from 'sonner';

import { useConfirm } from '@marzi/ui-web';

import { ErrorState } from '@/components/ui/ErrorState';
import { api, downloadAdminFile } from '@/lib/api';
import { cn } from '@/lib/cn';
import { fromDateTimeLocalValue, formatDateTime } from '@/lib/datetime';
import { flatLabel, personName, plural, serviceRequestStatus } from '@/lib/display';

const NEXT_STATUS: Record<string, string[]> = {
  PENDING: ['ASSIGNED', 'REJECTED'],
  ASSIGNED: ['IN_PROGRESS'],
  IN_PROGRESS: ['COMPLETED'],
};

const TAG_COLORS = [
  'bg-sky-100 text-sky-700',
  'bg-emerald-100 text-emerald-700',
  'bg-fuchsia-100 text-fuchsia-700',
  'bg-amber-100 text-amber-700',
  'bg-rose-100 text-rose-700',
  'bg-indigo-100 text-indigo-700',
];

function tagColor(tag: string) {
  let h = 0;
  for (let i = 0; i < tag.length; i++) h = (h * 31 + tag.charCodeAt(i)) & 0xffff;
  return TAG_COLORS[h % TAG_COLORS.length];
}

function StarRating({ value }: { value: number }) {
  const full = Math.round(value);
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((i) => (
        <Star
          key={i}
          className={cn(
            'h-3.5 w-3.5',
            i <= full ? 'fill-amber-400 text-amber-400' : 'text-gray-200',
          )}
        />
      ))}
      <span className="ml-1 text-xs text-gray-500">{value.toFixed(1)}</span>
    </span>
  );
}

function getAgeHours(createdAt: string): number {
  return (Date.now() - new Date(createdAt).getTime()) / 3600000;
}

function AgeBadge({ createdAt }: { createdAt: string }) {
  const age = getAgeHours(createdAt);
  if (age > 96) {
    return (
      <span className="ml-1.5 rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
        Critical
      </span>
    );
  }
  if (age > 48) {
    return (
      <span className="ml-1.5 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
        Urgent
      </span>
    );
  }
  return null;
}

/**
 * Full export, produced server-side.
 *
 * This used to build the CSV in the browser from `displayRequests` — only the
 * rows currently loaded AND currently filtered, across 10 columns that omitted
 * the description, assigned staff, every timestamp past creation, the SLA
 * deadline and the resolution. `GET /service-requests/export` returns the whole
 * result set with the complete record and IST timestamps.
 */
/** Tab -> the statuses the server should include, so the file matches the view. */
const TAB_EXPORT_STATUSES: Record<Tab, string | undefined> = {
  ALL: undefined,
  CREATED: 'PENDING',
  SCHEDULED: 'ASSIGNED,IN_PROGRESS,ACCEPTED',
  COMPLETED: 'COMPLETED,CLOSED',
};

async function exportCSV(tab: Tab) {
  const params = new URLSearchParams();
  const statuses = TAB_EXPORT_STATUSES[tab];
  if (statuses) params.set('status', statuses);
  const qs = params.toString();
  await downloadAdminFile(
    `/service-requests/export${qs ? `?${qs}` : ''}`,
    `service-requests-${new Date().toISOString().slice(0, 10)}.csv`,
  );
}

function isDisputed(sr: any): boolean {
  return sr.status === 'COMPLETED' && sr.rating != null && Number(sr.rating) <= 2;
}

// ─── Tab definitions ──────────────────────────────────────────────────────────

type Tab = 'ALL' | 'CREATED' | 'SCHEDULED' | 'COMPLETED';

const TABS: { key: Tab; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'CREATED', label: 'Created' },
  { key: 'SCHEDULED', label: 'Scheduled' },
  { key: 'COMPLETED', label: 'Completed' },
];

function filterByTab(requests: any[], tab: Tab): any[] {
  if (tab === 'ALL') return requests;
  if (tab === 'CREATED') return requests.filter((r) => r.status === 'PENDING');
  if (tab === 'SCHEDULED')
    return requests.filter(
      (r) => (r.status === 'ASSIGNED' || r.status === 'IN_PROGRESS') && r.scheduledTime,
    );
  if (tab === 'COMPLETED')
    return requests.filter((r) => r.status === 'COMPLETED' || r.status === 'CLOSED');
  return requests;
}

// ─── Inline tag editor ────────────────────────────────────────────────────────

function TagEditor({
  id,
  initialTags,
  onSave,
}: {
  id: string;
  initialTags: string[];
  onSave: (tags: string[]) => void;
}) {
  const [tags, setTags] = useState<string[]>(initialTags ?? []);
  const [input, setInput] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  function addTag() {
    const trimmed = input.trim();
    if (!trimmed || tags.includes(trimmed)) {
      setInput('');
      return;
    }
    const next = [...tags, trimmed];
    setTags(next);
    setInput('');
    onSave(next);
  }

  function removeTag(t: string) {
    const next = tags.filter((x) => x !== t);
    setTags(next);
    onSave(next);
  }

  return (
    <div className="mt-1 flex flex-wrap items-center gap-1">
      {tags.map((t) => (
        <span
          key={t}
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
            tagColor(t),
          )}
        >
          {t}
          <button
            type="button"
            onClick={() => removeTag(t)}
            className="leading-none hover:opacity-70"
          >
            &times;
          </button>
        </span>
      ))}
      <input
        ref={inputRef}
        className="w-20 rounded-full border border-gray-200 px-2 py-0.5 text-xs outline-none focus:border-primary-400"
        placeholder="+ tag"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            addTag();
          }
        }}
        onBlur={addTag}
      />
    </div>
  );
}

// ─── New request modal ────────────────────────────────────────────────────────

interface StaffOption {
  id: string;
  name: string;
  designation: string;
  categories: string[];
}

function NewRequestModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  // Ties each label to its field, so a screen reader names it.
  const fieldId = useId();
  const [form, setForm] = useState({
    residentId: '',
    category: '',
    description: '',
    scheduledTime: '',
    isPaid: false,
    reminderMinutes: '',
    tags: [] as string[],
    staffId: '',
  });
  const [tagInput, setTagInput] = useState('');
  const [residentSearch, setResidentSearch] = useState('');

  const { data: residents } = useQuery({
    queryKey: ['admin-residents-search'],
    queryFn: () => api.get<any[]>('/admin/residents'),
  });

  const { data: allStaff = [] } = useQuery<StaffOption[]>({
    queryKey: ['admin-staff'],
    queryFn: () => api.get<StaffOption[]>('/admin/staff'),
    staleTime: 60_000,
  });

  const filtered =
    residents?.filter((r: any) => {
      const q = residentSearch.toLowerCase();
      return (
        !q ||
        r.name?.toLowerCase().includes(q) ||
        flatLabel(r.flat).toLowerCase().includes(q) ||
        r.user?.name?.toLowerCase().includes(q)
      );
    }) ?? [];

  // Filter staff by category match — same logic as auto-assign
  const cat = form.category.toUpperCase();
  const relevantStaff = cat
    ? allStaff.filter((s) => s.categories.some((c) => c.toUpperCase() === cat))
    : [];
  const otherStaff = cat
    ? allStaff.filter((s) => !s.categories.some((c) => c.toUpperCase() === cat))
    : allStaff;

  const assignMutation = useMutation({
    mutationFn: ({ srId, staffId }: { srId: string; staffId: string }) =>
      api.patch(`/service-requests/${srId}/assign`, { staffIds: [staffId] }),
  });

  const createMutation = useMutation({
    mutationFn: (data: any) => api.post<any>('/admin/service-requests', data),
    onSuccess: async (sr) => {
      if (form.staffId && sr?.id) {
        try {
          await assignMutation.mutateAsync({ srId: sr.id, staffId: form.staffId });
        } catch {
          toast.error('Request created but staff assignment failed — assign manually.');
        }
      }
      toast.success('Service request created');
      onCreated();
      onClose();
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to create'),
  });

  function addTag() {
    const t = tagInput.trim();
    if (t && !form.tags.includes(t)) setForm((f) => ({ ...f, tags: [...f.tags, t] }));
    setTagInput('');
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.residentId || !form.category || !form.description) {
      toast.error('Resident, category and description are required');
      return;
    }
    createMutation.mutate({
      residentId: form.residentId,
      category: form.category,
      description: form.description,
      ...(form.scheduledTime && {
        scheduledTime: fromDateTimeLocalValue(form.scheduledTime) ?? undefined,
      }),
      isPaid: form.isPaid,
      ...(form.reminderMinutes && { reminderMinutes: Number(form.reminderMinutes) }),
      ...(form.tags.length && { tags: form.tags }),
    });
  }

  const selectedResident = residents?.find((r: any) => r.id === form.residentId);
  const busy = createMutation.isPending || assignMutation.isPending;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <h2 className="mb-4 text-lg font-bold text-gray-900">New Service Request</h2>
        <form onSubmit={submit} className="space-y-4">
          {/* Resident search */}
          <div>
            <label
              htmlFor={`${fieldId}-resident`}
              className="mb-1 block text-xs font-medium text-gray-600"
            >
              Resident *
            </label>
            <input
              id={`${fieldId}-resident`}
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-50"
              placeholder="Search by name or flat..."
              value={residentSearch}
              onChange={(e) => {
                setResidentSearch(e.target.value);
                if (form.residentId) setForm((f) => ({ ...f, residentId: '' }));
              }}
            />
            {residentSearch && !form.residentId && filtered.length > 0 && (
              <div className="mt-1 max-h-40 divide-y divide-gray-50 overflow-y-auto rounded-xl border border-gray-200">
                {filtered.slice(0, 10).map((r: any) => (
                  <button
                    key={r.id}
                    type="button"
                    className="w-full px-3 py-2 text-left text-sm hover:bg-gray-50"
                    onClick={() => {
                      setForm((f) => ({ ...f, residentId: r.id }));
                      setResidentSearch(`${personName(r, '')} — ${flatLabel(r.flat)}`);
                    }}
                  >
                    <span className="font-medium">{personName(r)}</span>
                    <span className="ml-2 text-gray-400">{flatLabel(r.flat)}</span>
                  </button>
                ))}
              </div>
            )}
            {selectedResident && (
              <p className="mt-1 text-xs text-primary-600">
                Selected: {personName(selectedResident)} — {flatLabel(selectedResident.flat)}
              </p>
            )}
          </div>

          {/* Category */}
          <div>
            <label
              htmlFor={`${fieldId}-category`}
              className="mb-1 block text-xs font-medium text-gray-600"
            >
              Category *
            </label>
            <input
              id={`${fieldId}-category`}
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-50"
              placeholder="e.g. Plumbing, Electrical..."
              value={form.category}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value, staffId: '' }))}
            />
          </div>

          {/* Assign To */}
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600">
              Assign To
              {relevantStaff.length > 0 && (
                <span className="ml-1.5 font-normal text-primary-500">
                  {relevantStaff.length} suggested for {form.category}
                </span>
              )}
            </label>
            <select
              className="w-full rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-50"
              value={form.staffId}
              onChange={(e) => setForm((f) => ({ ...f, staffId: e.target.value }))}
            >
              <option value="">Unassigned</option>
              {relevantStaff.length > 0 && (
                <optgroup label={`Suggested — ${form.category}`}>
                  {relevantStaff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} — {s.designation}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label={relevantStaff.length > 0 ? 'Other staff' : 'All staff'}>
                {otherStaff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} — {s.designation}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          {/* Description */}
          <div>
            <label
              htmlFor={`${fieldId}-description`}
              className="mb-1 block text-xs font-medium text-gray-600"
            >
              Description *
            </label>
            <textarea
              id={`${fieldId}-description`}
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-50"
              rows={3}
              placeholder="Describe the issue..."
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
            />
          </div>

          {/* Scheduled time */}
          <div>
            <label
              htmlFor={`${fieldId}-scheduled-time`}
              className="mb-1 block text-xs font-medium text-gray-600"
            >
              Scheduled Time
            </label>
            <input
              id={`${fieldId}-scheduled-time`}
              type="datetime-local"
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-50"
              value={form.scheduledTime}
              onChange={(e) => setForm((f) => ({ ...f, scheduledTime: e.target.value }))}
            />
          </div>

          {/* Remind before */}
          <div>
            <label
              htmlFor={`${fieldId}-remind-before-minutes`}
              className="mb-1 block text-xs font-medium text-gray-600"
            >
              Remind before (minutes)
            </label>
            <input
              id={`${fieldId}-remind-before-minutes`}
              type="number"
              min={1}
              className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-50"
              placeholder="e.g. 30"
              value={form.reminderMinutes}
              onChange={(e) => setForm((f) => ({ ...f, reminderMinutes: e.target.value }))}
            />
          </div>

          {/* Tags */}
          <div>
            <p className="mb-1 block text-xs font-medium text-gray-600">Tags</p>
            <div className="flex flex-wrap items-center gap-1">
              {form.tags.map((t) => (
                <span
                  key={t}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium',
                    tagColor(t),
                  )}
                >
                  {t}
                  <button
                    type="button"
                    aria-label={`Remove tag ${t}`}
                    onClick={() => setForm((f) => ({ ...f, tags: f.tags.filter((x) => x !== t) }))}
                    className="hover:opacity-70"
                  >
                    &times;
                  </button>
                </span>
              ))}
              <input
                aria-label="Add a tag"
                className="w-24 rounded-full border border-gray-200 px-2 py-0.5 text-xs outline-none focus:border-primary-400"
                placeholder="+ add tag"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ',') {
                    e.preventDefault();
                    addTag();
                  }
                }}
                onBlur={addTag}
              />
            </div>
          </div>

          {/* isPaid toggle */}
          <label className="flex cursor-pointer items-center gap-2">
            <input
              type="checkbox"
              className="rounded"
              checked={form.isPaid}
              onChange={(e) => setForm((f) => ({ ...f, isPaid: e.target.checked }))}
            />
            <span className="text-sm text-gray-700">Paid request</span>
          </label>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 rounded-xl border border-gray-200 py-2 text-sm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex-1 rounded-xl bg-primary-500 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              {busy ? 'Creating…' : 'Create Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────

export default function ServiceRequestsPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('ALL');
  const [assigningId, setAssigningId] = useState<string | null>(null);
  const [selectedStaffIds, setSelectedStaffIds] = useState<string[]>([]);
  const [scheduledTime, setScheduledTime] = useState('');
  const [disputeId, setDisputeId] = useState<string | null>(null);
  const [disputeNote, setDisputeNote] = useState('');
  const [showNewModal, setShowNewModal] = useState(false);

  const {
    data: allRequests,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['admin-service-requests', 'ALL'],
    queryFn: () => api.get<any[]>('/service-requests'),
  });

  const requests = allRequests;

  const { data: staff } = useQuery({
    queryKey: ['admin-staff'],
    queryFn: () => api.get<any[]>('/admin/staff'),
    enabled: assigningId !== null,
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, newStatus }: { id: string; newStatus: string }) =>
      api.patch(`/service-requests/${id}/status`, { status: newStatus }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-service-requests'] });
      toast.success('Status updated');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to update status'),
  });

  const assignMutation = useMutation({
    mutationFn: ({
      id,
      staffIds,
      scheduledTime,
    }: {
      id: string;
      staffIds: string[];
      scheduledTime?: string;
    }) =>
      api.patch(`/service-requests/${id}/assign`, {
        staffIds,
        scheduledTime: scheduledTime || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-service-requests'] });
      setAssigningId(null);
      setSelectedStaffIds([]);
      setScheduledTime('');
      toast.success('Staff assigned successfully');
    },
    onError: (err: any) => {
      if ((err as any).code === 'STAFF_OVERLOADED') {
        toast.error(err.message ?? 'Staff member already has 3 or more active assignments.');
      } else {
        toast.error(err?.message ?? 'Failed to assign staff');
      }
    },
  });

  const autoAssignMutation = useMutation({
    mutationFn: (id: string) => api.post(`/service-requests/${id}/auto-assign`, {}),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-service-requests'] });
      toast.success('Auto-assigned to available staff');
    },
    onError: (err: any) => toast.error(err?.message ?? 'Auto-assign failed'),
  });

  const resolveMutation = useMutation({
    mutationFn: ({ id, note }: { id: string; note: string }) =>
      api.patch(`/service-requests/${id}/status`, { status: 'CLOSED', adminNote: note }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-service-requests'] });
      setDisputeId(null);
      setDisputeNote('');
      toast.success('Dispute resolved');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const tagsMutation = useMutation({
    mutationFn: ({ id, tags }: { id: string; tags: string[] }) =>
      api.patch(`/admin/service-requests/${id}`, { tags }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['admin-service-requests'] }),
    onError: (err: Error) => toast.error(err.message ?? 'Failed to update tags'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/service-requests/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-service-requests'] });
      toast.success('Request deleted');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Failed to delete'),
  });

  const displayRequests = filterByTab(requests ?? [], tab);

  function countFor(t: Tab) {
    if (!allRequests) return null;
    return filterByTab(allRequests, t).length;
  }

  return (
    <div className="p-6 lg:p-8">
      {confirmDialog}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Service Requests</h1>
          <p className="mt-1 text-sm text-gray-500">{plural(displayRequests.length, 'request')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="rounded-xl bg-primary-500 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-600"
            onClick={() => setShowNewModal(true)}
          >
            + New Request
          </button>
          <button
            className="rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 transition-colors hover:border-gray-300"
            onClick={() =>
              exportCSV(tab).catch(() => toast.error('Export failed. Please try again.'))
            }
            disabled={!displayRequests.length}
          >
            Export CSV
          </button>
        </div>
      </div>

      {/* Tab filters */}
      <div className="mb-6 flex flex-wrap gap-2">
        {TABS.map(({ key, label }) => {
          const count = countFor(key);
          return (
            <button
              key={key}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
                tab === key
                  ? 'border-primary-500 bg-primary-500 text-white'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
              )}
              onClick={() => setTab(key)}
            >
              {label}
              {count !== null && (
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.5 text-xs font-semibold',
                    tab === key ? 'bg-white text-primary-600' : 'bg-gray-100 text-gray-600',
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        {isLoading ? (
          <div className="py-16 text-center text-gray-400">Loading…</div>
        ) : isError ? (
          <div className="p-6">
            <ErrorState
              onRetry={refetch}
              message="Service requests couldn't be loaded. Your data is safe — please try again."
            />
          </div>
        ) : !displayRequests.length ? (
          <div className="flex flex-col items-center py-16 text-center">
            <ClipboardList className="mb-3 h-10 w-10 text-gray-300" />
            <p className="font-medium text-gray-500">No service requests</p>
            <p className="mt-1 text-sm text-gray-400">
              {tab === 'ALL'
                ? 'New requests from residents will show up here.'
                : `No ${tab.toLowerCase()} requests.`}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  {[
                    'ID',
                    'Category / Tags',
                    'Resident',
                    'Unit',
                    'Status',
                    'Created / Scheduled',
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
                {displayRequests.map((sr) => {
                  const meta = serviceRequestStatus(sr.status);
                  const nextActions = NEXT_STATUS[sr.status] ?? [];
                  const disputed =
                    isDisputed(sr) || (sr.status === 'IN_PROGRESS' && sr.disputeReason);
                  const awaitingConfirm = sr.status === 'COMPLETED' && !sr.confirmedAt;
                  const residentName = personName(sr.resident);
                  const flatNumber = flatLabel(sr.resident?.flat);
                  const tags: string[] = sr.tags ?? [];
                  return (
                    <tr key={sr.id} className="hover:bg-gray-50">
                      <td className="px-4 py-3 font-mono text-xs text-gray-400">
                        <Link
                          href={`/service-requests/${sr.id}`}
                          className="hover:text-primary-600 hover:underline"
                        >
                          #{sr.id.slice(0, 8)}
                        </Link>
                      </td>
                      <td className="max-w-[240px] px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <p className="text-sm font-medium text-gray-900">{sr.category}</p>
                          <AgeBadge createdAt={sr.createdAt} />
                          {/* Paid / Free badge */}
                          {sr.isPaid ? (
                            <span className="ml-1 rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-700">
                              Paid
                            </span>
                          ) : (
                            <span className="ml-1 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-500">
                              Free
                            </span>
                          )}
                          {disputed && (
                            <span className="ml-1 rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-700">
                              Disputed
                            </span>
                          )}
                          {awaitingConfirm && (
                            <span className="ml-1 rounded-full bg-teal-100 px-2 py-0.5 text-xs font-semibold text-teal-700">
                              Awaiting Confirm
                            </span>
                          )}
                          {sr.autoAssigned && (
                            <span className="ml-1 rounded-full bg-violet-100 px-2 py-0.5 text-xs font-semibold text-violet-700">
                              Auto
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 truncate text-xs text-gray-400">{sr.description}</p>
                        {/* Tags inline editor */}
                        <TagEditor
                          id={sr.id}
                          initialTags={tags}
                          onSave={(newTags) => tagsMutation.mutate({ id: sr.id, tags: newTags })}
                        />
                        {/* Rating for completed */}
                        {sr.status === 'COMPLETED' && sr.rating != null && (
                          <div className="mt-1">
                            <StarRating value={Number(sr.rating)} />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-gray-700">{residentName}</td>
                      <td className="px-4 py-3 text-sm text-gray-500">{flatNumber}</td>
                      <td className="px-4 py-3">
                        <span
                          className={cn('rounded-full px-2.5 py-1 text-xs font-medium', meta.color)}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-gray-400">
                        <div>
                          {new Date(sr.createdAt).toLocaleDateString('en-IN', {
                            day: 'numeric',
                            month: 'short',
                          })}
                        </div>
                        {sr.scheduledTime && (
                          <div className="mt-0.5 font-medium text-primary-600">
                            Sched: {formatDateTime(sr.scheduledTime)}
                          </div>
                        )}
                        {sr.preferredTime && !sr.scheduledTime && (
                          <div className="mt-0.5 text-gray-400">Pref: {sr.preferredTime}</div>
                        )}
                        {sr.reminderMinutes != null && (
                          <div className="mt-0.5 text-gray-400">
                            Remind: {sr.reminderMinutes}m before
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-start gap-1.5">
                          {sr.status === 'PENDING' && (
                            <>
                              <button
                                className="rounded-lg bg-primary-50 px-2.5 py-1 text-xs text-primary-600 transition-colors hover:bg-primary-100"
                                onClick={() => {
                                  setAssigningId(sr.id);
                                  setSelectedStaffIds([]);
                                  setScheduledTime('');
                                }}
                              >
                                Assign
                              </button>
                              <button
                                className="rounded-lg bg-violet-50 px-2.5 py-1 text-xs text-violet-700 transition-colors hover:bg-violet-100"
                                onClick={() => autoAssignMutation.mutate(sr.id)}
                                disabled={autoAssignMutation.isPending}
                              >
                                Auto-Assign
                              </button>
                            </>
                          )}
                          {disputed && (
                            <button
                              className="rounded-lg bg-orange-50 px-2.5 py-1 text-xs text-orange-700 transition-colors hover:bg-orange-100"
                              onClick={() => {
                                setDisputeId(sr.id);
                                setDisputeNote('');
                              }}
                            >
                              Resolve Dispute
                            </button>
                          )}
                          {nextActions.map((action) => (
                            <button
                              key={action}
                              className="rounded-lg bg-gray-100 px-2.5 py-1 text-xs text-gray-700 transition-colors hover:bg-gray-200"
                              onClick={async () => {
                                if (
                                  action === 'REJECTED' &&
                                  !(await confirm({
                                    title: 'Reject this service request?',
                                    confirmLabel: 'Reject',
                                    destructive: true,
                                  }))
                                )
                                  return;
                                updateMutation.mutate({ id: sr.id, newStatus: action });
                              }}
                            >
                              → {serviceRequestStatus(action).label}
                            </button>
                          ))}
                          {/* Delete button */}
                          <button
                            className="rounded-lg bg-red-50 p-1 text-xs text-red-600 transition-colors hover:bg-red-100"
                            title="Delete request"
                            onClick={async () => {
                              if (
                                await confirm({
                                  title: 'Delete this service request?',
                                  body: 'This cannot be undone.',
                                  confirmLabel: 'Delete',
                                  destructive: true,
                                })
                              ) {
                                deleteMutation.mutate(sr.id);
                              }
                            }}
                            disabled={deleteMutation.isPending}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        {assigningId === sr.id && (
                          <div className="mt-2 space-y-2 rounded-lg bg-gray-50 p-3">
                            <p className="text-xs font-medium text-gray-500">
                              Select staff (multiple allowed)
                            </p>
                            <div className="max-h-32 space-y-1 overflow-y-auto rounded border border-gray-200 bg-white p-2">
                              {staff?.map((s: any) => (
                                <label
                                  key={s.id}
                                  className="flex cursor-pointer items-center gap-2 text-sm"
                                >
                                  <input
                                    type="checkbox"
                                    checked={selectedStaffIds.includes(s.id)}
                                    onChange={(e) => {
                                      setSelectedStaffIds((prev) =>
                                        e.target.checked
                                          ? [...prev, s.id]
                                          : prev.filter((x) => x !== s.id),
                                      );
                                    }}
                                  />
                                  {s.name ?? s.designation}
                                </label>
                              ))}
                            </div>
                            <div>
                              <label
                                htmlFor={`arrival-${sr.id}`}
                                className="mb-1 block text-xs text-gray-500"
                              >
                                Scheduled arrival (optional)
                              </label>
                              <input
                                id={`arrival-${sr.id}`}
                                type="datetime-local"
                                className="w-full rounded border p-1 text-sm"
                                value={scheduledTime}
                                onChange={(e) => setScheduledTime(e.target.value)}
                              />
                            </div>
                            <div className="flex gap-2">
                              <button
                                className="flex-1 rounded bg-primary-500 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                                onClick={() => {
                                  if (selectedStaffIds.length) {
                                    // Convert the local wall-clock value to a
                                    // real instant. Sending "2026-09-05T16:30"
                                    // as-is let the server parse it in ITS zone.
                                    assignMutation.mutate({
                                      id: sr.id,
                                      staffIds: selectedStaffIds,
                                      scheduledTime:
                                        fromDateTimeLocalValue(scheduledTime) ?? undefined,
                                    });
                                  }
                                }}
                                disabled={!selectedStaffIds.length || assignMutation.isPending}
                              >
                                {assignMutation.isPending ? 'Assigning…' : 'Confirm'}
                              </button>
                              <button
                                className="flex-1 rounded bg-gray-200 py-1.5 text-xs text-gray-700"
                                onClick={() => {
                                  setAssigningId(null);
                                  setSelectedStaffIds([]);
                                  setScheduledTime('');
                                }}
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Dispute modal */}
      {disputeId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6">
            <h2 className="mb-2 text-lg font-bold">Resolve Dispute</h2>
            <p className="mb-4 text-sm text-gray-500">
              Provide an admin resolution note for this disputed service request.
            </p>
            <textarea
              value={disputeNote}
              onChange={(e) => setDisputeNote(e.target.value)}
              rows={4}
              placeholder="Describe how the dispute was resolved..."
              className="mb-4 w-full rounded-xl border border-gray-200 px-4 py-2.5 text-sm text-gray-800 outline-none transition-colors focus:border-primary-400 focus:ring-2 focus:ring-primary-50"
            />
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setDisputeId(null);
                  setDisputeNote('');
                }}
                className="flex-1 rounded-xl border border-gray-200 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                onClick={() =>
                  disputeId && resolveMutation.mutate({ id: disputeId, note: disputeNote })
                }
                disabled={!disputeNote.trim() || resolveMutation.isPending}
                className="flex-1 rounded-xl bg-primary-500 py-2 text-sm font-semibold text-white disabled:opacity-50"
              >
                {resolveMutation.isPending ? 'Resolving…' : 'Mark Resolved'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New request modal */}
      {showNewModal && (
        <NewRequestModal
          onClose={() => setShowNewModal(false)}
          onCreated={() => qc.invalidateQueries({ queryKey: ['admin-service-requests'] })}
        />
      )}
    </div>
  );
}
