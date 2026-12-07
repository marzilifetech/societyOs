'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Star, UserCheck } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { formatWhen, resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Badge,
  Button,
  Card,
  Checkbox,
  DateField,
  Heading,
  PageHeader,
  Select,
  Skeleton,
  StatusChip,
  Text,
  TextField,
  TextLink,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/datetime';
import { flatLabel, personName, serviceRequestStatus } from '@/lib/display';
import {
  draftChanges,
  draftFrom,
  type DetailDraft,
  type ServiceRequestRow,
} from '@/lib/service-requests';

type Detail = ServiceRequestRow & {
  assignedStaff?: {
    id: string;
    user?: { name?: string | null } | null;
    designation?: string | null;
  }[];
  ratingNote?: string | null;
  resolvedAt?: string | null;
};

interface StaffMember {
  id: string;
  name: string;
  designation: string;
  categories: string[];
}

function invalidateAll(qc: ReturnType<typeof useQueryClient>, id: string) {
  void qc.invalidateQueries({ queryKey: ['service-request', id] });
  void qc.invalidateQueries({ queryKey: ['admin-service-requests'] });
}

/**
 * The editable details. Nothing saves until "Save changes" — the old page
 * saved each field the moment focus left it, so tabbing through the form
 * could change a request without anyone meaning to.
 */
function DetailsForm({ sr }: { sr: Detail }) {
  const qc = useQueryClient();
  const [draft, setDraft] = useState<DetailDraft>(() => draftFrom(sr));
  const [tried, setTried] = useState(false);
  const set = <K extends keyof DetailDraft>(key: K, value: DetailDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  const { patch, errors } = draftChanges(sr, draft);
  const dirty = Object.keys(patch).length > 0;
  const shown = (e: string | undefined) => (tried ? e : undefined);

  const save = useMutation({
    mutationFn: () => api.patch(`/admin/service-requests/${sr.id}`, patch),
    onSuccess: () => {
      toast.success('Changes saved');
      invalidateAll(qc, sr.id);
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Card>
      <form
        noValidate
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          setTried(true);
          if (Object.keys(errors).length || !dirty) return;
          save.mutate();
        }}
      >
        <Heading level={2}>Details</Heading>
        <TextField
          label="Description"
          multiline
          rows={3}
          value={draft.description}
          onChangeText={(t) => set('description', t)}
          error={shown(errors.description)}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Category"
            value={draft.category}
            onChangeText={(t) => set('category', t)}
            error={shown(errors.category)}
          />
          {/*
            The picker shows, and returns, SOCIETY time (IST). Reading the raw
            ISO string with `.slice(0, 16)` put UTC wall-clock into a local
            field, so the value here disagreed with the list by 5h30m and
            drifted by another 5h30m on every save.
          */}
          <DateField
            label="Scheduled"
            mode="datetime"
            value={draft.scheduled}
            onChangeText={(t) => set('scheduled', t)}
            hint={
              sr.scheduledTime
                ? `Now ${formatDateTime(sr.scheduledTime)}, society time.`
                : undefined
            }
          />
          <TextField
            label="Reminder, minutes before"
            keyboardType="number-pad"
            value={draft.reminder}
            onChangeText={(t) => set('reminder', t)}
            placeholder="30"
            error={shown(errors.reminder)}
          />
        </div>
        <Checkbox
          label="Paid request"
          description="The resident pays for this service."
          value={draft.isPaid}
          onValueChange={(v) => set('isPaid', v)}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={save.isPending} disabled={!dirty}>
            Save changes
          </Button>
          {dirty ? (
            <Button tone="ghost" onPress={() => setDraft(draftFrom(sr))}>
              Discard changes
            </Button>
          ) : null}
        </div>
      </form>
    </Card>
  );
}

function StaffCard({ sr }: { sr: Detail }) {
  const qc = useQueryClient();
  const [choice, setChoice] = useState<string | null>(null);
  const assigned = sr.assignedStaff ?? [];
  const assignedIds = new Set(assigned.map((s) => s.id));

  const staffQuery = useQuery({
    queryKey: ['admin-staff'],
    queryFn: () => api.get<StaffMember[]>('/admin/staff'),
    staleTime: 60_000,
  });

  // Staff whose categories match come first, as auto-assign would pick them.
  const cat = sr.category.toUpperCase();
  const free = (staffQuery.data ?? []).filter((s) => !assignedIds.has(s.id));
  const suggested = free.filter((s) => s.categories.some((c) => c.toUpperCase() === cat));
  const options = [
    ...suggested.map((s) => ({ value: s.id, label: `${s.name} — ${s.designation} (suggested)` })),
    ...free
      .filter((s) => !suggested.includes(s))
      .map((s) => ({ value: s.id, label: `${s.name} — ${s.designation}` })),
  ];

  const assign = useMutation({
    mutationFn: (staffId: string) =>
      api.patch(`/service-requests/${sr.id}/assign`, { staffIds: [staffId] }),
    onSuccess: () => {
      toast.success('Staff assigned');
      setChoice(null);
      invalidateAll(qc, sr.id);
    },
    onError: (err: Error) => toast.error(err.message || 'Not assigned. Please try again.'),
  });

  return (
    <Card>
      <div className="flex flex-col gap-4">
        <Heading level={2}>Staff</Heading>
        {assigned.length ? (
          <ul className="flex flex-wrap gap-2" aria-label="Assigned staff">
            {assigned.map((s) => (
              <li key={s.id}>
                <Badge tone="primary">
                  <UserCheck aria-hidden="true" className="mr-1 inline size-4" />
                  {s.user?.name ?? s.designation ?? 'Staff member'}
                </Badge>
              </li>
            ))}
          </ul>
        ) : (
          <Text tone="muted">Nobody is assigned yet.</Text>
        )}
        {staffQuery.isLoading ? <Skeleton height={48} /> : null}
        {staffQuery.isError ? (
          <Text tone="destructive">Staff could not be loaded. Refresh the page to try again.</Text>
        ) : null}
        {staffQuery.isSuccess ? (
          <div className="flex flex-wrap items-end gap-3">
            <Select
              className="min-w-64 flex-1"
              label={assigned.length ? 'Add someone' : 'Assign someone'}
              value={choice}
              onChange={setChoice}
              options={options}
              placeholder={options.length ? 'Choose a staff member' : 'Everyone is assigned'}
              hint={
                suggested.length ? `${suggested.length} suggested for ${sr.category}.` : undefined
              }
              disabled={options.length === 0}
            />
            <Button
              loading={assign.isPending}
              disabled={!choice}
              onPress={() => choice && assign.mutate(choice)}
            >
              Assign
            </Button>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

function Body({ sr }: { sr: Detail }) {
  const status = serviceRequestStatus(sr.status);
  const tags = sr.tags ?? [];
  // Remount the form whenever the saved values change, so it shows them.
  const formKey = [
    sr.description,
    sr.category,
    sr.scheduledTime,
    sr.reminderMinutes,
    sr.isPaid,
  ].join('|');

  return (
    <div className="flex flex-col gap-6">
      <Card padding="md">
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip tone={status.tone}>{status.label}</StatusChip>
            <Badge tone={sr.isPaid ? 'primary' : 'neutral'}>{sr.isPaid ? 'Paid' : 'Free'}</Badge>
            {tags.map((t) => (
              <Badge key={t} tone="neutral">
                #{t}
              </Badge>
            ))}
          </div>
          <Text>
            {personName(sr.resident)} · Flat {flatLabel(sr.resident?.flat)}
          </Text>
          <Text variant="caption" tone="muted">
            Raised {formatWhen(new Date(sr.createdAt))}
            {sr.resolvedAt ? ` · Resolved ${formatWhen(new Date(sr.resolvedAt))}` : ''}
          </Text>
        </div>
      </Card>

      <DetailsForm key={formKey} sr={sr} />
      <StaffCard sr={sr} />

      {sr.rating != null ? (
        <Card>
          <div className="flex flex-col gap-2">
            <Heading level={2}>Resident’s rating</Heading>
            <span className="inline-flex items-center gap-1.5 text-bodyStrong">
              <Star aria-hidden="true" className="size-5 fill-current text-tone-progress-ink" />
              {Number(sr.rating).toFixed(1)} of 5
            </span>
            {sr.ratingNote ? <Text tone="muted">“{sr.ratingNote}”</Text> : null}
          </div>
        </Card>
      ) : null}
    </div>
  );
}

export default function ServiceRequestDetailPage() {
  const { id } = useParams<{ id: string }>();

  const query = useQuery({
    queryKey: ['service-request', id],
    queryFn: () => api.get<Detail>(`/service-requests/${id}`),
    enabled: Boolean(id),
  });
  const sr = query.data;

  return (
    <div className="flex max-w-3xl flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title={sr ? sr.category : 'Service request'}
        description={sr ? `Request #${sr.id.slice(0, 8)}` : undefined}
        back={
          <TextLink asChild>
            <Link href="/service-requests">
              <ArrowLeft aria-hidden="true" className="size-5" />
              Service requests
            </Link>
          </TextLink>
        }
      />
      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => false })}
        loading={
          <div className="flex flex-col gap-4">
            <Skeleton height={120} />
            <Skeleton height={320} />
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{ title: 'Request not found' }}
      >
        {sr ? <Body sr={sr} /> : null}
      </AsyncState>
    </div>
  );
}
