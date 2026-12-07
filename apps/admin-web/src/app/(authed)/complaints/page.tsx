'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Inbox } from 'lucide-react';
import { useState, useMemo } from 'react';
import { LineChart, Line, ResponsiveContainer, Tooltip } from 'recharts';
import { toast } from 'sonner';

import { colorVar } from '@marzi/tokens';
import { resolveAsyncState, type StatusTone } from '@marzi/ui-core';
import {
  AsyncState,
  Badge,
  Button,
  Card,
  ChipGroup,
  Heading,
  PageHeader,
  Select,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  useConfirm,
} from '@marzi/ui-web';

import type { Complaint, ComplaintStatus } from '@societyos/api-client';

import { api } from '@/lib/api';
import { flatLabel, humanizeEnum, personName, plural } from '@/lib/display';
import { useUrlState } from '@/lib/url-state';

/** A complaint's status in words, with the tone its chip takes. */
const STATUS_META: Record<ComplaintStatus, { label: string; tone: StatusTone }> = {
  OPEN: { label: 'Open', tone: 'info' },
  UNDER_REVIEW: { label: 'Being reviewed', tone: 'progress' },
  RESOLVED: { label: 'Resolved', tone: 'success' },
  CLOSED: { label: 'Closed', tone: 'neutral' },
  REJECTED: { label: 'Rejected', tone: 'danger' },
};

const ALL_STATUSES: ComplaintStatus[] = ['OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED', 'CLOSED'];

const FILTER_OPTIONS = ['ALL', 'OPEN', 'UNDER_REVIEW', 'RESOLVED', 'REJECTED', 'CLOSED'] as const;
type FilterOption = (typeof FILTER_OPTIONS)[number];

type StaffMember = { id: string; name: string; role: string };
type ComplaintWithResident = Complaint & {
  // As GET /admin/complaints returns it: the name is on the user, the flat is
  // { block, number }. (It used to be typed as resident.name / unit.flatNumber,
  // which the API never sent — so both were always blank.)
  resident?: {
    user?: { name: string | null } | null;
    flat?: { block: string; number: string } | null;
  } | null;
  adminNote?: string;
  // H1: assignment is now a first-class field, not a parsed adminNote prefix.
  assignedTo?: { id: string; name: string } | null;
};

function buildTrendData(complaints: ComplaintWithResident[]): { date: string; count: number }[] {
  const now = Date.now();
  const msPerDay = 86400000;
  const days: { date: string; count: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(now - i * msPerDay);
    days.push({
      date: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
      count: 0,
    });
  }
  complaints.forEach((c) => {
    const dayLabel = new Date(c.createdAt).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
    });
    const entry = days.find((d) => d.date === dayLabel);
    if (entry) entry.count += 1;
  });
  return days;
}

function TrendChart({ complaints }: { complaints: ComplaintWithResident[] }) {
  const data = useMemo(() => buildTrendData(complaints), [complaints]);
  return (
    <Card padding="sm">
      <Text variant="caption" tone="muted">
        Complaints — last 14 days
      </Text>
      <ResponsiveContainer width="100%" height={80}>
        <LineChart data={data}>
          <Tooltip
            contentStyle={{
              background: colorVar('card'),
              border: `1px solid ${colorVar('border')}`,
              borderRadius: 8,
              color: colorVar('foreground'),
              fontSize: 12,
            }}
            formatter={(v: number) => [v, 'complaints']}
            labelFormatter={(l: string) => l}
          />
          <Line
            type="monotone"
            dataKey="count"
            stroke={colorVar('primary')}
            strokeWidth={2}
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </Card>
  );
}

function ComplaintCard({
  c,
  staff,
  onUpdate,
  onAssign,
}: {
  c: ComplaintWithResident;
  staff: StaffMember[];
  onUpdate: (id: string, status: ComplaintStatus, adminNote?: string) => void;
  onAssign: (id: string, staffId: string, staffName: string) => void;
}) {
  const [confirm, confirmDialog] = useConfirm();
  const meta = STATUS_META[c.status];
  const [selectedStatus, setSelectedStatus] = useState<ComplaintStatus>(c.status);
  const [adminNote, setAdminNote] = useState('');
  const [showAssign, setShowAssign] = useState(false);
  const [selectedStaffId, setSelectedStaffId] = useState<string | null>(null);
  const showNote = selectedStatus === 'RESOLVED' || selectedStatus === 'CLOSED';

  // Fall back to the legacy "Assigned to: X (id)" adminNote shape for rows
  // that pre-date the assignedTo column (H1) and haven't been re-assigned yet.
  const legacyMatch = c.adminNote?.match(/^Assigned to: (.+) \((.+)\)$/);
  const assignedName = c.assignedTo?.name ?? legacyMatch?.[1] ?? null;

  function handleAssign() {
    const s = staff.find((m) => m.id === selectedStaffId);
    if (!s) return;
    onAssign(c.id, s.id, s.name);
    setShowAssign(false);
    setSelectedStaffId(null);
  }

  async function update() {
    if (
      selectedStatus === 'REJECTED' &&
      !(await confirm({
        title: 'Reject this complaint?',
        body: 'It will be closed without a resolution.',
        confirmLabel: 'Reject',
        destructive: true,
      }))
    )
      return;
    const note = showNote ? adminNote.trim() : undefined;
    onUpdate(c.id, selectedStatus, note || undefined);
  }

  return (
    <Card padding="md">
      {confirmDialog}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
              <Badge tone="neutral">{humanizeEnum(c.category)}</Badge>
              {c.isAnonymous && <Badge tone="neutral">Anonymous</Badge>}
              {assignedName && <Badge tone="primary">Assigned: {assignedName}</Badge>}
            </div>
            <Heading level={3}>{c.title}</Heading>
            <Text variant="body" tone="muted" numberOfLines={2}>
              {c.description}
            </Text>
            {c.adminNote && !assignedName && (
              <Text variant="caption" tone="muted">
                Office note: {c.adminNote}
              </Text>
            )}
          </div>
          <div className="shrink-0 text-right">
            {/* An anonymous complaint shows neither name nor flat: the flat alone
                says who it is. */}
            {!c.isAnonymous && c.resident && (
              <>
                <Text variant="label">{personName(c.resident, 'Resident')}</Text>
                <Text variant="caption" tone="muted">
                  {flatLabel(c.resident.flat)}
                </Text>
              </>
            )}
            <Text variant="caption" tone="muted">
              {new Date(c.createdAt).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </Text>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-border pt-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-56">
              <Select<ComplaintStatus>
                label="Status"
                value={selectedStatus}
                onChange={setSelectedStatus}
                options={ALL_STATUSES.map((s) => ({ value: s, label: STATUS_META[s].label }))}
              />
            </div>
            <Button
              size="sm"
              accessibilityLabel={`Update the status of ${c.title}`}
              onPress={() => void update()}
            >
              Update
            </Button>
            {staff.length > 0 && (
              <Button size="sm" tone="outline" onPress={() => setShowAssign((v) => !v)}>
                {assignedName ? 'Reassign' : 'Assign staff'}
              </Button>
            )}
          </div>
          {showNote && (
            <TextField
              label="Resolution note (optional)"
              value={adminNote}
              onChangeText={setAdminNote}
              multiline
              rows={2}
              maxLength={500}
            />
          )}
          {showAssign && (
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-56 flex-1">
                <Select
                  label="Staff member"
                  placeholder="Choose someone"
                  value={selectedStaffId}
                  onChange={setSelectedStaffId}
                  options={staff.map((s) => ({ value: s.id, label: `${s.name} — ${s.role}` }))}
                />
              </div>
              <Button size="sm" disabled={!selectedStaffId} onPress={handleAssign}>
                Assign
              </Button>
              <Button size="sm" tone="ghost" onPress={() => setShowAssign(false)}>
                Cancel
              </Button>
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}

export default function ComplaintsPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useUrlState<FilterOption>('status', 'ALL', FILTER_OPTIONS);

  const query = useQuery({
    queryKey: ['admin-complaints', filter],
    queryFn: () =>
      api.get<ComplaintWithResident[]>(
        `/admin/complaints${filter !== 'ALL' ? `?status=${filter}` : ''}`,
      ),
  });

  // Fetch all for counts and trend chart
  const { data: allComplaints } = useQuery({
    queryKey: ['admin-complaints', 'ALL'],
    queryFn: () => api.get<ComplaintWithResident[]>('/admin/complaints'),
  });

  const { data: staff = [] } = useQuery({
    queryKey: ['admin-staff'],
    queryFn: () => api.get<StaffMember[]>('/admin/staff'),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      status,
      adminNote,
    }: {
      id: string;
      status: ComplaintStatus;
      adminNote?: string;
    }) =>
      api.patch(`/admin/complaints/${id}/status`, { status, ...(adminNote ? { adminNote } : {}) }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-complaints'] });
      toast.success('Status updated');
    },
    onError: (err: Error & { code?: string }) => {
      toast.error(err.code ? `${err.message} (${err.code})` : err.message);
    },
  });

  const assignMutation = useMutation({
    mutationFn: ({ id, staffId, staffName }: { id: string; staffId: string; staffName: string }) =>
      api.patch(`/admin/complaints/${id}/assign`, { staffId, staffName }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['admin-complaints'] });
      toast.success('Staff assigned');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const countFor = (f: FilterOption) => {
    if (!allComplaints) return null;
    if (f === 'ALL') return allComplaints.length;
    return allComplaints.filter((c) => c.status === f).length;
  };
  const complaints = query.data;
  const state = resolveAsyncState(query);

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Complaints"
        description={
          complaints ? plural(complaints.length, 'complaint') : 'What residents have raised.'
        }
      />

      {allComplaints && allComplaints.length > 0 && <TrendChart complaints={allComplaints} />}

      <ChipGroup<FilterOption>
        accessibilityLabel="Show complaints"
        value={[filter]}
        onChange={(v) => setFilter(v[0] ?? 'ALL')}
        options={FILTER_OPTIONS.map((f) => {
          const label = f === 'ALL' ? 'All' : STATUS_META[f].label;
          const count = countFor(f);
          return { value: f, label: count === null ? label : `${label} (${count})` };
        })}
      />

      <AsyncState
        state={state}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={160} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Inbox aria-hidden="true" />,
          title: filter === 'ALL' ? 'No complaints yet' : 'None with this status',
          body:
            filter === 'ALL'
              ? 'Complaints residents raise will appear here.'
              : 'Choose another status to see the rest.',
        }}
      >
        <div className="flex flex-col gap-3">
          {(complaints ?? []).map((c) => (
            <ComplaintCard
              key={c.id}
              c={c}
              staff={staff}
              onUpdate={(id, status, adminNote) => updateMutation.mutate({ id, status, adminNote })}
              onAssign={(id, staffId, staffName) =>
                assignMutation.mutate({ id, staffId, staffName })
              }
            />
          ))}
        </div>
      </AsyncState>
    </div>
  );
}
