'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, ChevronRight, Plus } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Badge,
  Button,
  Card,
  ChipGroup,
  Heading,
  PageHeader,
  Skeleton,
  StatusChip,
  Text,
  useConfirm,
} from '@marzi/ui-web';

import { EventDialog, NotifyDialog, type EventRecord } from '@/components/events/EventDialogs';
import { api } from '@/lib/api';
import { formatDateTime } from '@/lib/datetime';
import { humanizeEnum } from '@/lib/display';
import { eventStatusView, seatsView, sortEvents } from '@/lib/events';

/**
 * As GET /admin/events returns it: every event, cancelled ones included
 * (`/events` returns only PUBLISHED rows). `registeredCount` is confirmed
 * places; the waitlist is not counted.
 */
type AdminEvent = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  startAt: string;
  venue: string;
  maxAttendees: number | null;
  registeredCount: number;
  status: string;
};

type Row = EventRecord & { status: string };

const toRow = (e: AdminEvent): Row => ({
  id: e.id,
  title: e.title,
  description: e.description,
  category: e.category,
  date: e.startAt,
  venue: e.venue,
  capacity: e.maxAttendees,
  registered: e.registeredCount,
  status: e.status,
});

const FILTERS = ['UPCOMING', 'PAST', 'ALL'] as const;
type Filter = (typeof FILTERS)[number];
const FILTER_LABEL: Record<Filter, string> = {
  UPCOMING: 'Upcoming',
  PAST: 'Past and cancelled',
  ALL: 'All',
};

function SeatsBar({ registered, capacity }: { registered: number; capacity: number | null }) {
  const seats = seatsView(registered, capacity);
  return (
    <div className="flex flex-col gap-1.5">
      <Text variant="caption" tone={seats.full ? 'emphasis' : 'muted'}>
        {seats.label}
      </Text>
      {seats.percent !== null ? (
        <div aria-hidden="true" className="h-2 overflow-hidden rounded-pill bg-muted">
          <div
            className={
              seats.full ? 'h-full rounded-pill bg-emphasis' : 'h-full rounded-pill bg-primary'
            }
            style={{ width: `${seats.percent}%` }}
          />
        </div>
      ) : null}
    </div>
  );
}

function EventCard({
  event,
  busy,
  onEdit,
  onNotify,
  onCancel,
  onDelete,
}: {
  event: Row;
  busy: boolean;
  onEdit: () => void;
  onNotify: () => void;
  onCancel: () => void;
  onDelete: () => void;
}) {
  const state = eventStatusView(event);
  const live = !state.past;
  return (
    <Card padding="md" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{humanizeEnum(event.category ?? 'OTHER')}</Badge>
            <StatusChip tone={state.tone}>{state.label}</StatusChip>
          </div>
          <Heading level={2}>
            <Link
              href={`/events/${event.id}`}
              className="inline-flex items-center gap-1 rounded-control hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {event.title}
              <ChevronRight aria-hidden="true" className="size-5" />
            </Link>
          </Heading>
          <Text tone="muted">
            {formatDateTime(event.date)} · {event.venue}
          </Text>
          {event.description ? <Text numberOfLines={2}>{event.description}</Text> : null}
        </div>
      </div>

      <SeatsBar registered={event.registered} capacity={event.capacity} />

      <div className="flex flex-wrap gap-2">
        <Button size="sm" tone="outline" disabled={busy} onPress={onEdit}>
          Edit
        </Button>
        {live && event.registered > 0 ? (
          <Button size="sm" tone="outline" disabled={busy} onPress={onNotify}>
            Message the people coming
          </Button>
        ) : null}
        {event.status === 'PUBLISHED' && live ? (
          <Button size="sm" tone="outline" disabled={busy} onPress={onCancel}>
            Cancel event
          </Button>
        ) : null}
        <Button size="sm" tone="destructive" disabled={busy} onPress={onDelete}>
          Delete
        </Button>
      </div>
    </Card>
  );
}

export default function EventsPage() {
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>('UPCOMING');
  // `null`: closed; `'new'`: publishing one; an event: editing it.
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [notifying, setNotifying] = useState<Row | null>(null);

  const query = useQuery({
    queryKey: ['admin-events'],
    queryFn: () => api.get<AdminEvent[]>('/admin/events'),
  });
  const all = sortEvents((query.data ?? []).map(toRow));
  const rows =
    filter === 'ALL' ? all : all.filter((e) => eventStatusView(e).past === (filter === 'PAST'));

  const done = (message: string) => () => {
    void qc.invalidateQueries({ queryKey: ['admin-events'] });
    toast.success(message);
  };
  const failed = (err: Error) => toast.error(err.message || 'Not saved. Please try again.');

  // The `/events` routes: cancelling there tells the people registered.
  const cancel = useMutation({
    mutationFn: (id: string) => api.patch(`/events/${id}/cancel`, {}),
    onSuccess: done('Event cancelled. The people registered have been told.'),
    onError: failed,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.delete(`/events/admin/${id}`),
    onSuccess: done('Event deleted'),
    onError: failed,
  });

  async function confirmCancel(e: Row) {
    const ok = await confirm({
      title: `Cancel ${e.title}?`,
      body: 'The people registered are told. It stays listed here, marked cancelled.',
      confirmLabel: 'Cancel event',
      destructive: true,
    });
    if (ok) cancel.mutate(e.id);
  }

  async function confirmDelete(e: Row) {
    const ok = await confirm({
      title: `Delete ${e.title}?`,
      body: 'This removes the event, its registrations and its feedback for good. Nobody is told. To call it off, cancel it instead.',
      confirmLabel: 'Delete for good',
      destructive: true,
    });
    if (ok) remove.mutate(e.id);
  }

  const countOf = (f: Filter) =>
    f === 'ALL' ? all.length : all.filter((e) => eventStatusView(e).past === (f === 'PAST')).length;

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title="Events"
        description="What is on in the society. Residents register in the app."
        actions={
          <Button icon={<Plus />} onPress={() => setEditing('new')}>
            New event
          </Button>
        }
      />

      <ChipGroup<Filter>
        accessibilityLabel="Which events"
        value={[filter]}
        onChange={(v) => setFilter(v[0] ?? 'UPCOMING')}
        options={FILTERS.map((f) => ({ value: f, label: `${FILTER_LABEL[f]} (${countOf(f)})` }))}
      />

      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => rows.length === 0 })}
        loading={
          <div className="flex flex-col gap-3">
            {[1, 2, 3].map((i) => (
              <Skeleton key={i} height={180} />
            ))}
          </div>
        }
        onRetry={() => void query.refetch()}
        empty={{
          icon: <Calendar aria-hidden="true" />,
          title: filter === 'PAST' ? 'Nothing here yet' : 'No upcoming events',
          body:
            filter === 'PAST'
              ? 'Events that have taken place or were cancelled appear here.'
              : 'Publish one and every resident is told.',
          ...(filter === 'PAST'
            ? {}
            : { action: { label: 'New event', onPress: () => setEditing('new') } }),
        }}
      >
        <ul className="flex flex-col gap-4">
          {rows.map((e) => (
            <li key={e.id}>
              <EventCard
                event={e}
                busy={cancel.isPending || remove.isPending}
                onEdit={() => setEditing(e)}
                onNotify={() => setNotifying(e)}
                onCancel={() => void confirmCancel(e)}
                onDelete={() => void confirmDelete(e)}
              />
            </li>
          ))}
        </ul>
      </AsyncState>

      {editing ? (
        <EventDialog
          event={editing === 'new' ? undefined : editing}
          onClose={() => setEditing(null)}
        />
      ) : null}
      {notifying ? <NotifyDialog event={notifying} onClose={() => setNotifying(null)} /> : null}
    </div>
  );
}
