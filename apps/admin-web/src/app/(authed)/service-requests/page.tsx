'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ClipboardList, Download, Plus, Star, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useId, useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import { formatWhen, resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Badge,
  Button,
  Checkbox,
  ChipGroup,
  DataTable,
  DateField,
  Dialog,
  IconButton,
  PageHeader,
  Select,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import { api, downloadAdminFile } from '@/lib/api';
import { formatDateTime, fromDateTimeLocalValue } from '@/lib/datetime';
import { flatLabel, personName, plural, serviceRequestStatus } from '@/lib/display';
import {
  filterByTab,
  isDisputed,
  nextStatuses,
  parseTags,
  waitingFlag,
  type ServiceRequestRow,
  type ServiceRequestTab,
} from '@/lib/service-requests';
import { useUrlState } from '@/lib/url-state';

// ─── Shapes ──────────────────────────────────────────────────────────────────

type ServiceRequest = ServiceRequestRow;
type Person = NonNullable<ServiceRequestRow['resident']>;
type Tab = ServiceRequestTab;

interface StaffOption {
  id: string;
  name: string;
  designation: string;
  categories: string[];
}

const TABS: { key: Tab; label: string }[] = [
  { key: 'ALL', label: 'All' },
  { key: 'CREATED', label: 'New' },
  { key: 'SCHEDULED', label: 'Scheduled' },
  { key: 'COMPLETED', label: 'Completed' },
];
const TAB_KEYS = TABS.map((t) => t.key);

/** Tab -> the statuses the server should include, so the file matches the view. */
const TAB_EXPORT_STATUSES: Record<Tab, string | undefined> = {
  ALL: undefined,
  CREATED: 'PENDING',
  SCHEDULED: 'ASSIGNED,IN_PROGRESS,ACCEPTED',
  COMPLETED: 'COMPLETED,CLOSED',
};

/**
 * Full export, produced server-side: `GET /service-requests/export` returns
 * the whole result set with the complete record and IST timestamps, not just
 * the rows on screen.
 */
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

const QUERY_KEY = ['admin-service-requests'];

function refName(sr: ServiceRequest): string {
  return `#${sr.id.slice(0, 8)}`;
}

/** "Plumbing request from Asha Rao" — names a row's buttons for a screen reader. */
function describe(sr: ServiceRequest): string {
  return `${sr.category} request from ${personName(sr.resident)}`;
}

// ─── Assign ──────────────────────────────────────────────────────────────────

function AssignDialog({ request, onClose }: { request: ServiceRequest; onClose: () => void }) {
  const qc = useQueryClient();
  const [staffIds, setStaffIds] = useState<string[]>([]);
  const [arrival, setArrival] = useState('');

  const staffQuery = useQuery({
    queryKey: ['admin-staff'],
    queryFn: () => api.get<StaffOption[]>('/admin/staff'),
    staleTime: 60_000,
  });

  const assign = useMutation({
    mutationFn: () =>
      api.patch(`/service-requests/${request.id}/assign`, {
        staffIds,
        // The picker's wall-clock time as a real instant; sent as-is, the
        // server read "2026-09-05T16:30" in ITS zone.
        scheduledTime: fromDateTimeLocalValue(arrival) ?? undefined,
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(`Assigned ${plural(staffIds.length, 'person', 'people')}`);
      onClose();
    },
    onError: (err: Error & { code?: string }) =>
      toast.error(
        err.code === 'STAFF_OVERLOADED'
          ? (err.message ?? 'That person already has 3 or more jobs open.')
          : (err.message ?? 'Staff were not assigned. Please try again.'),
      ),
  });

  const staff = staffQuery.data ?? [];

  return (
    <Dialog
      open
      onClose={onClose}
      title="Assign staff"
      description={`${describe(request)}, ${flatLabel(request.resident?.flat)}.`}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={assign.isPending}
            disabled={staffIds.length === 0}
            onPress={() => assign.mutate()}
          >
            Assign
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <fieldset className="flex flex-col gap-1">
          <legend className="mb-2 text-label text-foreground">Staff — choose one or more</legend>
          {staffQuery.isLoading ? <Skeleton height={144} /> : null}
          {staffQuery.isError ? (
            <Text tone="destructive">Staff could not be loaded. Close this and try again.</Text>
          ) : null}
          {staffQuery.isSuccess && staff.length === 0 ? (
            <Text tone="muted">No staff yet. Add staff first, then assign them here.</Text>
          ) : null}
          <div className="max-h-72 overflow-y-auto">
            {staff.map((s) => (
              <Checkbox
                key={s.id}
                label={s.name || s.designation}
                description={s.name ? s.designation : undefined}
                value={staffIds.includes(s.id)}
                onValueChange={(on) =>
                  setStaffIds((prev) => (on ? [...prev, s.id] : prev.filter((x) => x !== s.id)))
                }
              />
            ))}
          </div>
        </fieldset>
        <DateField
          label="Arrival time (optional)"
          mode="datetime"
          value={arrival}
          onChangeText={setArrival}
          hint="When the staff should reach the flat."
        />
      </div>
    </Dialog>
  );
}

// ─── Resolve a dispute ───────────────────────────────────────────────────────

function DisputeDialog({ request, onClose }: { request: ServiceRequest; onClose: () => void }) {
  const qc = useQueryClient();
  const [note, setNote] = useState('');

  const resolve = useMutation({
    mutationFn: () =>
      api.patch(`/service-requests/${request.id}/status`, {
        status: 'CLOSED',
        adminNote: note.trim(),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success('Dispute resolved and the request closed');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not resolved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      title="Resolve dispute"
      description={`${describe(request)}. Say how it was settled; the request closes with this note.`}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={resolve.isPending}
            disabled={!note.trim()}
            onPress={() => resolve.mutate()}
          >
            Mark resolved
          </Button>
        </>
      }
    >
      {request.disputeReason ? (
        <Text tone="muted" className="mb-4">
          The resident said: “{request.disputeReason}”
        </Text>
      ) : null}
      <TextField
        label="Resolution note"
        multiline
        rows={4}
        value={note}
        onChangeText={setNote}
        placeholder="What was agreed with the resident"
      />
    </Dialog>
  );
}

// ─── Tags ────────────────────────────────────────────────────────────────────

function TagsDialog({ request, onClose }: { request: ServiceRequest; onClose: () => void }) {
  const qc = useQueryClient();
  const [text, setText] = useState((request.tags ?? []).join(', '));

  const save = useMutation({
    mutationFn: () => api.patch(`/admin/service-requests/${request.id}`, { tags: parseTags(text) }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success('Tags saved');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Tags were not saved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      size="sm"
      title="Edit tags"
      description={describe(request)}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button loading={save.isPending} onPress={() => save.mutate()}>
            Save tags
          </Button>
        </>
      }
    >
      <TextField
        label="Tags"
        value={text}
        onChangeText={setText}
        placeholder="urgent, lift, block A"
        hint="Separate tags with commas. Leave empty to remove them all."
      />
    </Dialog>
  );
}

// ─── New request ─────────────────────────────────────────────────────────────

const UNASSIGNED = 'UNASSIGNED';

function NewRequestDialog({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const formId = useId();
  const [tried, setTried] = useState(false);
  const [residentSearch, setResidentSearch] = useState('');
  const [form, setForm] = useState({
    residentId: '',
    category: '',
    description: '',
    scheduledTime: '',
    isPaid: false,
    reminderMinutes: '',
    tags: '',
    staffId: UNASSIGNED,
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const { data: residents = [] } = useQuery({
    queryKey: ['admin-residents-search'],
    queryFn: () => api.get<Person[]>('/admin/residents'),
  });

  const { data: allStaff = [] } = useQuery({
    queryKey: ['admin-staff'],
    queryFn: () => api.get<StaffOption[]>('/admin/staff'),
    staleTime: 60_000,
  });

  const q = residentSearch.trim().toLowerCase();
  const matches =
    q && !form.residentId
      ? residents
          .filter(
            (r) =>
              personName(r, '').toLowerCase().includes(q) ||
              flatLabel(r.flat).toLowerCase().includes(q),
          )
          .slice(0, 10)
      : [];
  const selected = residents.find((r) => r.id === form.residentId);

  // Staff whose categories match come first, as auto-assign would pick them.
  const cat = form.category.trim().toUpperCase();
  const suggested = cat
    ? allStaff.filter((s) => s.categories.some((c) => c.toUpperCase() === cat))
    : [];
  const others = allStaff.filter((s) => !suggested.includes(s));
  const staffOptions = [
    { value: UNASSIGNED, label: 'Unassigned' },
    ...suggested.map((s) => ({ value: s.id, label: `${s.name} — ${s.designation} (suggested)` })),
    ...others.map((s) => ({ value: s.id, label: `${s.name} — ${s.designation}` })),
  ];

  const reminder = form.reminderMinutes.trim();
  const reminderValid = !reminder || (/^\d+$/.test(reminder) && Number(reminder) > 0);
  const errors = {
    resident: form.residentId ? undefined : 'Choose a resident from the list.',
    category: form.category.trim() ? undefined : 'Say what kind of work this is.',
    description: form.description.trim() ? undefined : 'Describe the problem.',
    reminder: reminderValid ? undefined : 'Enter minutes as a whole number, like 30.',
  };
  const shown = (e: string | undefined) => (tried ? e : undefined);

  const create = useMutation({
    mutationFn: async () => {
      const tags = parseTags(form.tags);
      const sr = await api.post<{ id?: string }>('/admin/service-requests', {
        residentId: form.residentId,
        category: form.category.trim(),
        description: form.description.trim(),
        ...(form.scheduledTime && {
          scheduledTime: fromDateTimeLocalValue(form.scheduledTime) ?? undefined,
        }),
        isPaid: form.isPaid,
        ...(reminder && { reminderMinutes: Number(reminder) }),
        ...(tags.length && { tags }),
      });
      if (form.staffId === UNASSIGNED || !sr?.id) return { assignFailed: false };
      try {
        await api.patch(`/service-requests/${sr.id}/assign`, { staffIds: [form.staffId] });
        return { assignFailed: false };
      } catch {
        return { assignFailed: true };
      }
    },
    onSuccess: ({ assignFailed }) => {
      void qc.invalidateQueries({ queryKey: QUERY_KEY });
      if (assignFailed) {
        toast.error('Request created, but staff were not assigned. Assign them from the list.');
      } else {
        toast.success('Service request created');
      }
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not created. Please try again.'),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (Object.values(errors).some(Boolean)) return;
    create.mutate();
  }

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title="New service request"
      description="Raise a request on a resident’s behalf."
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button type="submit" form={formId} loading={create.isPending}>
            Create request
          </Button>
        </>
      }
    >
      <form id={formId} onSubmit={submit} noValidate className="flex flex-col gap-5">
        <div>
          <TextField
            label="Resident"
            value={residentSearch}
            onChangeText={(t) => {
              setResidentSearch(t);
              if (form.residentId) set('residentId', '');
            }}
            placeholder="Type a name or flat, like A-101"
            hint={
              selected ? `Chosen: ${personName(selected)}, ${flatLabel(selected.flat)}` : undefined
            }
            error={shown(errors.resident)}
          />
          {matches.length > 0 ? (
            <ul
              aria-label="Matching residents"
              className="mt-2 max-h-56 overflow-y-auto rounded-control border border-border"
            >
              {matches.map((r) => (
                <li key={r.id}>
                  <Button
                    tone="ghost"
                    fullWidth
                    className="justify-start rounded-none"
                    onPress={() => {
                      set('residentId', r.id);
                      setResidentSearch(`${personName(r, '')} — ${flatLabel(r.flat)}`);
                    }}
                  >
                    {personName(r)} · {flatLabel(r.flat)}
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          {q && !form.residentId && matches.length === 0 ? (
            <Text variant="caption" tone="muted" className="mt-1.5">
              No resident matches “{residentSearch.trim()}”.
            </Text>
          ) : null}
        </div>

        <TextField
          label="Category"
          value={form.category}
          onChangeText={(t) => setForm((f) => ({ ...f, category: t, staffId: UNASSIGNED }))}
          placeholder="Plumbing, Electrical…"
          error={shown(errors.category)}
        />

        <Select
          label="Assign to"
          value={form.staffId}
          onChange={(v) => set('staffId', v)}
          options={staffOptions}
          hint={
            suggested.length
              ? `${plural(suggested.length, 'person', 'people')} suggested for ${form.category.trim()}.`
              : undefined
          }
        />

        <TextField
          label="Description"
          multiline
          rows={3}
          value={form.description}
          onChangeText={(t) => set('description', t)}
          placeholder="What needs fixing, and where"
          error={shown(errors.description)}
        />

        <div className="grid gap-5 sm:grid-cols-2">
          <DateField
            label="Scheduled time (optional)"
            mode="datetime"
            value={form.scheduledTime}
            onChangeText={(t) => set('scheduledTime', t)}
          />
          <TextField
            label="Remind before, in minutes (optional)"
            keyboardType="number-pad"
            value={form.reminderMinutes}
            onChangeText={(t) => set('reminderMinutes', t)}
            placeholder="30"
            error={shown(errors.reminder)}
          />
        </div>

        <TextField
          label="Tags (optional)"
          value={form.tags}
          onChangeText={(t) => set('tags', t)}
          placeholder="urgent, lift"
          hint="Separate tags with commas."
        />

        <Checkbox
          label="Paid request"
          description="The resident pays for this service."
          value={form.isPaid}
          onValueChange={(v) => set('isPaid', v)}
        />
      </form>
    </Dialog>
  );
}

// ─── The list ────────────────────────────────────────────────────────────────

function RequestCell({ sr, now }: { sr: ServiceRequest; now: number }) {
  const age = waitingFlag(sr, now);
  const tags = sr.tags ?? [];
  return (
    <div className="flex max-w-sm flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <Link
          href={`/service-requests/${sr.id}`}
          className="text-bodyStrong text-link underline-offset-4 hover:underline"
        >
          {sr.category}
        </Link>
        <Text as="span" variant="caption" tone="muted" className="font-mono">
          {refName(sr)}
        </Text>
      </div>
      <Text variant="caption" tone="muted" numberOfLines={2}>
        {sr.description}
      </Text>
      <div className="flex flex-wrap gap-1">
        {age ? <Badge tone={age.tone}>{age.label}</Badge> : null}
        <Badge tone={sr.isPaid ? 'primary' : 'neutral'}>{sr.isPaid ? 'Paid' : 'Free'}</Badge>
        {isDisputed(sr) ? <Badge tone="warning">Disputed</Badge> : null}
        {sr.status === 'COMPLETED' && !sr.confirmedAt ? (
          <Badge tone="info">Awaiting confirmation</Badge>
        ) : null}
        {sr.autoAssigned ? <Badge tone="neutral">Auto-assigned</Badge> : null}
        {tags.map((t) => (
          <Badge key={t} tone="neutral">
            #{t}
          </Badge>
        ))}
      </div>
      {sr.status === 'COMPLETED' && sr.rating != null ? (
        <span className="inline-flex items-center gap-1 text-caption text-muted-foreground">
          <Star aria-hidden="true" className="size-4 fill-current text-tone-progress-ink" />
          Rated {Number(sr.rating).toFixed(1)} of 5
        </span>
      ) : null}
    </div>
  );
}

function WhenCell({ sr }: { sr: ServiceRequest }) {
  return (
    <div className="flex flex-col gap-0.5">
      <Text variant="caption">Raised {formatWhen(new Date(sr.createdAt))}</Text>
      {sr.scheduledTime ? (
        <Text variant="caption" tone="primary">
          Scheduled {formatDateTime(sr.scheduledTime)}
        </Text>
      ) : null}
      {sr.preferredTime && !sr.scheduledTime ? (
        <Text variant="caption" tone="muted">
          Prefers {sr.preferredTime}
        </Text>
      ) : null}
      {sr.reminderMinutes != null ? (
        <Text variant="caption" tone="muted">
          Reminder {sr.reminderMinutes} min before
        </Text>
      ) : null}
    </div>
  );
}

/** The verb on a status button: "Mark in progress", or "Reject". */
function actionLabel(status: string): string {
  if (status === 'REJECTED') return 'Reject';
  return `Mark ${serviceRequestStatus(status).label.toLowerCase()}`;
}

export default function ServiceRequestsPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [tab, setTab] = useUrlState<Tab>('tab', 'ALL', TAB_KEYS);
  const [assignFor, setAssignFor] = useState<ServiceRequest | null>(null);
  const [disputeFor, setDisputeFor] = useState<ServiceRequest | null>(null);
  const [tagsFor, setTagsFor] = useState<ServiceRequest | null>(null);
  const [creating, setCreating] = useState(false);

  const query = useQuery({
    queryKey: [...QUERY_KEY, 'ALL'],
    queryFn: () => api.get<ServiceRequest[]>('/service-requests'),
  });

  const invalidate = () => void qc.invalidateQueries({ queryKey: QUERY_KEY });

  const updateStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: string }) =>
      api.patch(`/service-requests/${id}/status`, { status }),
    onSuccess: (_data, { status }) => {
      invalidate();
      toast.success(`Marked ${serviceRequestStatus(status).label.toLowerCase()}`);
    },
    onError: (err: Error) => toast.error(err.message || 'Status not changed. Please try again.'),
  });

  const autoAssign = useMutation({
    mutationFn: (id: string) => api.post(`/service-requests/${id}/auto-assign`, {}),
    onSuccess: () => {
      invalidate();
      toast.success('Assigned to available staff');
    },
    onError: (err: Error) => toast.error(err.message || 'Auto-assign failed. Assign by hand.'),
  });

  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/admin/service-requests/${id}`),
    onSuccess: () => {
      invalidate();
      toast.success('Request deleted');
    },
    onError: (err: Error) => toast.error(err.message || 'Not deleted. Please try again.'),
  });

  async function changeStatus(sr: ServiceRequest, status: string) {
    if (
      status === 'REJECTED' &&
      !(await confirm({
        title: 'Reject this service request?',
        body: `${describe(sr)}. The resident will see it was rejected.`,
        confirmLabel: 'Reject',
        destructive: true,
      }))
    ) {
      return;
    }
    updateStatus.mutate({ id: sr.id, status });
  }

  async function deleteRequest(sr: ServiceRequest) {
    const ok = await confirm({
      title: 'Delete this service request?',
      body: `${describe(sr)}. This cannot be undone.`,
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (ok) remove.mutate(sr.id);
  }

  const all = query.data ?? [];
  const rows = filterByTab(all, tab);
  const state = resolveAsyncState(query, {
    isEmpty: (data) => filterByTab(data as ServiceRequest[], tab).length === 0,
  });
  const now = Date.now();

  const columns: DataColumn<ServiceRequest>[] = [
    { key: 'request', header: 'Request', cell: (sr) => <RequestCell sr={sr} now={now} /> },
    {
      key: 'resident',
      header: 'Resident',
      cell: (sr) => (
        <div className="flex flex-col">
          <Text variant="bodyStrong">{personName(sr.resident)}</Text>
          <Text variant="caption" tone="muted">
            {flatLabel(sr.resident?.flat)}
          </Text>
        </div>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (sr) => {
        const meta = serviceRequestStatus(sr.status);
        return <StatusChip tone={meta.tone}>{meta.label}</StatusChip>;
      },
    },
    { key: 'when', header: 'When', cell: (sr) => <WhenCell sr={sr} /> },
    {
      key: 'actions',
      header: 'Actions',
      hideHeader: true,
      cell: (sr) => (
        <div className="flex flex-wrap items-center gap-2">
          {sr.status === 'PENDING' ? (
            <>
              <Button
                size="sm"
                accessibilityLabel={`Assign staff to the ${describe(sr)}`}
                onPress={() => setAssignFor(sr)}
              >
                Assign
              </Button>
              <Button
                size="sm"
                tone="outline"
                loading={autoAssign.isPending && autoAssign.variables === sr.id}
                accessibilityLabel={`Auto-assign the ${describe(sr)}`}
                onPress={() => autoAssign.mutate(sr.id)}
              >
                Auto-assign
              </Button>
            </>
          ) : null}
          {isDisputed(sr) ? (
            <Button
              size="sm"
              tone="outline"
              accessibilityLabel={`Resolve the dispute on the ${describe(sr)}`}
              onPress={() => setDisputeFor(sr)}
            >
              Resolve dispute
            </Button>
          ) : null}
          {nextStatuses(sr.status).map((status) => (
            <Button
              key={status}
              size="sm"
              tone={status === 'REJECTED' ? 'destructive' : 'outline'}
              loading={
                updateStatus.isPending &&
                updateStatus.variables?.id === sr.id &&
                updateStatus.variables.status === status
              }
              accessibilityLabel={`${actionLabel(status)}: ${describe(sr)}`}
              onPress={() => void changeStatus(sr, status)}
            >
              {actionLabel(status)}
            </Button>
          ))}
          <Button
            size="sm"
            tone="ghost"
            accessibilityLabel={`Edit the tags on the ${describe(sr)}`}
            onPress={() => setTagsFor(sr)}
          >
            Tags
          </Button>
          <IconButton
            icon={<Trash2 />}
            tone="destructive"
            disabled={remove.isPending && remove.variables === sr.id}
            accessibilityLabel={`Delete the ${describe(sr)}`}
            onPress={() => void deleteRequest(sr)}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title="Service requests"
        description={query.data ? plural(rows.length, 'request') : 'Jobs residents have asked for.'}
        actions={
          <>
            <Button icon={<Plus />} onPress={() => setCreating(true)}>
              New request
            </Button>
            <Button
              tone="outline"
              icon={<Download />}
              disabled={!rows.length}
              onPress={() =>
                void exportCSV(tab).catch(() => toast.error('Export failed. Please try again.'))
              }
            >
              Export CSV
            </Button>
          </>
        }
      />

      <ChipGroup<Tab>
        accessibilityLabel="Show service requests"
        value={[tab]}
        onChange={(v) => setTab(v[0] ?? 'ALL')}
        options={TABS.map(({ key, label }) => ({
          value: key,
          label: query.data ? `${label} (${filterByTab(all, key).length})` : label,
        }))}
      />

      <AsyncState
        state={state}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} height={96} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <ClipboardList aria-hidden="true" />,
          title: tab === 'ALL' ? 'No service requests yet' : 'None here',
          body:
            tab === 'ALL'
              ? 'Requests residents raise will appear here.'
              : 'Choose another filter to see the rest.',
        }}
      >
        <DataTable
          caption="Service requests"
          density="compact"
          columns={columns}
          rows={rows}
          rowKey={(sr) => sr.id}
        />
      </AsyncState>

      {assignFor ? <AssignDialog request={assignFor} onClose={() => setAssignFor(null)} /> : null}
      {disputeFor ? (
        <DisputeDialog request={disputeFor} onClose={() => setDisputeFor(null)} />
      ) : null}
      {tagsFor ? <TagsDialog request={tagsFor} onClose={() => setTagsFor(null)} /> : null}
      {creating ? <NewRequestDialog onClose={() => setCreating(false)} /> : null}
    </div>
  );
}
