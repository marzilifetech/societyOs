'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Calendar, MessageSquare, Users } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Button,
  Card,
  DataTable,
  EmptyState,
  Heading,
  PageHeader,
  Skeleton,
  Stat,
  StatusChip,
  Text,
  TextLink,
  useConfirm,
  type DataColumn,
} from '@marzi/ui-web';

import { EventDialog, NotifyDialog, type EventRecord } from '@/components/events/EventDialogs';
import { api } from '@/lib/api';
import { formatDate, formatDateTime } from '@/lib/datetime';
import { humanizeEnum, plural } from '@/lib/display';
import { eventStatusView, seatsView } from '@/lib/events';

/**
 * As GET /events/:id returns it: the event row with `registrationCount`
 * (confirmed places). The page read `startAt`, `maxAttendees` and
 * `registeredCount`, which this route does not send, so it showed "Invalid
 * Date" and no places.
 */
interface EventDetail {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  date: string;
  venue: string;
  capacity: number | null;
  status: string;
  registrationCount: number;
}

interface Attendee {
  id: string;
  name: string | null;
  flatNumber: string | null;
  phone: string | null;
  registeredAt: string;
  waitlisted: boolean;
}

interface Feedback {
  reviewCount: number;
  avgRating: number | null;
  reviews: { rating: number; comment: string | null; residentName: string; createdAt: string }[];
}

const ATTENDEE_COLUMNS: DataColumn<Attendee>[] = [
  { key: 'name', header: 'Resident', cell: (a) => a.name ?? '—' },
  { key: 'flat', header: 'Flat', cell: (a) => a.flatNumber ?? '—' },
  { key: 'phone', header: 'Phone', cell: (a) => a.phone ?? '—' },
  { key: 'when', header: 'Registered', cell: (a) => formatDate(a.registeredAt) || '—' },
  {
    key: 'place',
    header: 'Place',
    cell: (a) =>
      a.waitlisted ? (
        <StatusChip tone="warning">Waitlist</StatusChip>
      ) : (
        <StatusChip tone="success">Confirmed</StatusChip>
      ),
  },
];

function FeedbackCard({ eventId }: { eventId: string }) {
  const query = useQuery({
    queryKey: ['event-feedback', eventId],
    queryFn: () => api.get<Feedback>(`/admin/events/${eventId}/feedback`),
  });
  const { data } = query;
  return (
    <Card padding="lg" className="flex flex-col gap-4">
      <Heading level={2}>What people thought</Heading>
      <AsyncState
        state={resolveAsyncState(query, { isEmpty: () => !data?.reviewCount })}
        loading={<Skeleton height={96} />}
        onRetry={() => void query.refetch()}
        empty={{
          icon: <MessageSquare aria-hidden="true" />,
          title: 'No feedback yet',
          body: 'Residents who came can rate it in the app.',
        }}
      >
        {data ? (
          <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Stat
                label="Average rating"
                value={data.avgRating === null ? '—' : `${data.avgRating.toFixed(1)} of 5`}
              />
              <Stat label="Ratings" value={data.reviewCount} />
            </div>
            <ul className="flex flex-col divide-y divide-border">
              {data.reviews.map((r) => (
                <li key={`${r.residentName}-${r.createdAt}`} className="flex flex-col gap-1 py-3">
                  {r.comment ? <Text>{r.comment}</Text> : null}
                  <Text variant="caption" tone="muted">
                    {r.rating} of 5 · {r.residentName} · {formatDate(r.createdAt)}
                  </Text>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </AsyncState>
    </Card>
  );
}

export default function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [confirm, confirmDialog] = useConfirm();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(false);
  const [notifying, setNotifying] = useState(false);

  const query = useQuery({
    queryKey: ['event', id],
    queryFn: () => api.get<EventDetail>(`/events/${id}`),
    retry: (count, err: Error) => !/not found/i.test(err.message) && count < 2,
  });
  const event = query.data;
  const notFound = query.isError && /not found/i.test(query.error.message);

  const attendees = useQuery({
    queryKey: ['event-attendees', id],
    queryFn: () => api.get<Attendee[]>(`/admin/events/${id}/attendees`),
    enabled: Boolean(event),
  });
  const waitlist = attendees.data?.filter((a) => a.waitlisted).length ?? 0;

  const cancel = useMutation({
    mutationFn: () => api.patch(`/events/${id}/cancel`, {}),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['event', id] });
      void qc.invalidateQueries({ queryKey: ['admin-events'] });
      toast.success('Event cancelled. The people registered have been told.');
    },
    onError: (err: Error) => toast.error(err.message || 'Not cancelled. Please try again.'),
  });

  async function confirmCancel(e: EventDetail) {
    const ok = await confirm({
      title: `Cancel ${e.title}?`,
      body: 'The people registered are told. It stays listed, marked cancelled.',
      confirmLabel: 'Cancel event',
      destructive: true,
    });
    if (ok) cancel.mutate();
  }

  const state = event ? eventStatusView(event) : null;
  const record: EventRecord | null = event
    ? {
        id: event.id,
        title: event.title,
        description: event.description,
        category: event.category,
        date: event.date,
        venue: event.venue,
        capacity: event.capacity,
        registered: event.registrationCount,
      }
    : null;

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      {confirmDialog}
      <PageHeader
        title={event?.title ?? 'Event'}
        description={event ? `${formatDateTime(event.date)} · ${event.venue}` : undefined}
        back={
          <TextLink asChild>
            <Link href="/events">
              <ArrowLeft aria-hidden="true" className="size-5" />
              Events
            </Link>
          </TextLink>
        }
        actions={
          event && state ? (
            <div className="flex flex-wrap gap-2">
              <Button tone="outline" onPress={() => setEditing(true)}>
                Edit
              </Button>
              {!state.past && event.registrationCount > 0 ? (
                <Button tone="outline" onPress={() => setNotifying(true)}>
                  Message the people coming
                </Button>
              ) : null}
              {event.status === 'PUBLISHED' && !state.past ? (
                <Button
                  tone="destructive"
                  loading={cancel.isPending}
                  onPress={() => void confirmCancel(event)}
                >
                  Cancel event
                </Button>
              ) : null}
            </div>
          ) : null
        }
      />

      {notFound ? (
        <Card padding="lg">
          <EmptyState
            icon={<Calendar aria-hidden="true" />}
            title="Event not found"
            body="It may have been deleted, or the link is wrong."
          />
        </Card>
      ) : (
        <AsyncState
          state={resolveAsyncState(query, { isEmpty: () => false })}
          loading={
            <div className="flex flex-col gap-4">
              <Skeleton height={96} />
              <Skeleton height={240} />
            </div>
          }
          onRetry={() => void query.refetch()}
          empty={{ title: 'Event not found' }}
        >
          {event && state ? (
            <div className="flex flex-col gap-6">
              <div className="grid gap-4 sm:grid-cols-3">
                <Card padding="md" className="flex flex-col gap-2">
                  <Text variant="caption" tone="muted">
                    {humanizeEnum(event.category ?? 'OTHER')}
                  </Text>
                  <div>
                    <StatusChip tone={state.tone}>{state.label}</StatusChip>
                  </div>
                </Card>
                <Stat
                  label="Confirmed places"
                  value={
                    event.capacity
                      ? `${event.registrationCount} of ${event.capacity}`
                      : event.registrationCount
                  }
                  hint={
                    seatsView(event.registrationCount, event.capacity).full ? 'Full' : undefined
                  }
                />
                <Stat label="On the waitlist" value={attendees.data ? waitlist : '—'} />
              </div>

              {event.description ? (
                <Card padding="lg" className="flex flex-col gap-2">
                  <Heading level={2}>About</Heading>
                  <Text className="whitespace-pre-line">{event.description}</Text>
                </Card>
              ) : null}

              <Card padding="lg" className="flex flex-col gap-4">
                <Heading level={2}>
                  People registered
                  {attendees.data ? ` (${attendees.data.length})` : ''}
                </Heading>
                <AsyncState
                  state={resolveAsyncState(attendees, {
                    isEmpty: () => !attendees.data?.length,
                  })}
                  loading={<Skeleton height={160} />}
                  onRetry={() => void attendees.refetch()}
                  empty={{
                    icon: <Users aria-hidden="true" />,
                    title: 'Nobody yet',
                    body: 'Residents who register in the app are listed here.',
                  }}
                >
                  <DataTable
                    caption={`People registered for ${event.title}`}
                    density="compact"
                    columns={ATTENDEE_COLUMNS}
                    rows={attendees.data ?? []}
                    rowKey={(a) => a.id}
                  />
                </AsyncState>
                {waitlist ? (
                  <Text variant="caption" tone="muted">
                    {plural(waitlist, 'person', 'people')} on the waitlist get a place if someone
                    drops out.
                  </Text>
                ) : null}
              </Card>

              {/* Nothing sets COMPLETED: feedback opens once the event's time has passed. */}
              {state.past && event.status !== 'CANCELLED' ? (
                <FeedbackCard eventId={event.id} />
              ) : null}
            </div>
          ) : null}
        </AsyncState>
      )}

      {editing && record ? <EventDialog event={record} onClose={() => setEditing(false)} /> : null}
      {notifying && record ? (
        <NotifyDialog event={record} onClose={() => setNotifying(false)} />
      ) : null}
    </div>
  );
}
