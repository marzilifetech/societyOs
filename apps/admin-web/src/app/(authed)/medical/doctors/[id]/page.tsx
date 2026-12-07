'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Calendar, MessageSquare, Star } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Badge,
  Button,
  Card,
  ChipGroup,
  DataTable,
  EmptyState,
  Heading,
  PageHeader,
  Skeleton,
  StatusChip,
  Tabs,
  Text,
  TextLink,
  type DataColumn,
} from '@marzi/ui-web';

import { DAYS } from '@/components/medical/DoctorFormDialog';
import { api } from '@/lib/api';
import { dayLabel, plural } from '@/lib/display';
import { appointmentStatusView } from '@/lib/medical-admin';

interface Doctor {
  id: string;
  name: string;
  designation: string;
  specialty?: string;
  qualifications?: string;
  availableDays?: string[];
}

interface DoctorAppointment {
  id: string;
  residentName: string;
  flat: string;
  date: string;
  slot: string;
  status: string;
}

/** As GET /medical/admin/medical/staff/:id/ratings returns it. */
interface DoctorRatings {
  avg: number;
  count: number;
  recent: Array<{
    rating: number;
    comment: string | null;
    residentName: string;
    createdAt: string;
  }>;
}

type Tab = 'schedule' | 'appointments' | 'ratings';

const LOADING = (
  <div className="flex flex-col gap-3">
    {[1, 2, 3].map((i) => (
      <Skeleton key={i} height={56} />
    ))}
  </div>
);

const APPT_COLUMNS: DataColumn<DoctorAppointment>[] = [
  { key: 'resident', header: 'Resident', cell: (a) => a.residentName },
  { key: 'flat', header: 'Flat', cell: (a) => a.flat },
  { key: 'date', header: 'Date', cell: (a) => dayLabel(a.date) },
  { key: 'slot', header: 'Time', cell: (a) => a.slot },
  {
    key: 'status',
    header: 'Status',
    cell: (a) => {
      const view = appointmentStatusView(a.status);
      return <StatusChip tone={view.tone}>{view.label}</StatusChip>;
    },
  },
];

function ScheduleCard({ doctor }: { doctor: Doctor }) {
  const qc = useQueryClient();
  const saved = doctor.availableDays ?? [];
  const [editing, setEditing] = useState(false);
  const [days, setDays] = useState<string[]>(saved);

  const save = useMutation({
    mutationFn: () =>
      api.patch(`/medical/admin/medical/staff/${doctor.id}`, { availableDays: days }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['doctor', doctor.id] });
      setEditing(false);
      toast.success('Days saved');
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Card>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Heading level={2}>Days available</Heading>
          {editing ? null : (
            <Button
              size="sm"
              tone="outline"
              onPress={() => {
                setDays(saved);
                setEditing(true);
              }}
            >
              Change days
            </Button>
          )}
        </div>
        {editing ? (
          <>
            <ChipGroup
              multiple
              accessibilityLabel="Days available"
              value={days}
              onChange={setDays}
              options={DAYS.map((d) => ({ value: d, label: d }))}
            />
            <div className="flex flex-wrap gap-3">
              <Button loading={save.isPending} onPress={() => save.mutate()}>
                Save days
              </Button>
              <Button tone="ghost" onPress={() => setEditing(false)}>
                Cancel
              </Button>
            </div>
          </>
        ) : (
          <ul className="flex flex-wrap gap-2" aria-label="Days available">
            {saved.length ? (
              DAYS.filter((d) => saved.includes(d)).map((d) => (
                <li key={d}>
                  <Badge tone="primary">{d}</Badge>
                </li>
              ))
            ) : (
              <li>
                <Text tone="muted">No days set, so residents cannot book them.</Text>
              </li>
            )}
          </ul>
        )}
      </div>
    </Card>
  );
}

/** The Ratings tab: residents' scores and comments for this doctor. */
function RatingsPanel({ id }: { id: string }) {
  const query = useQuery<DoctorRatings>({
    queryKey: ['doctor-ratings', id],
    queryFn: () => api.get<DoctorRatings>(`/medical/admin/medical/staff/${id}/ratings`),
  });
  const ratings = query.data;

  return (
    <AsyncState
      state={resolveAsyncState(query, { isEmpty: (d) => !(d as DoctorRatings).count })}
      loading={LOADING}
      onRetry={() => void query.refetch()}
      empty={{
        icon: <MessageSquare aria-hidden="true" />,
        title: 'No reviews yet',
        body: 'What residents say after an appointment will appear here.',
      }}
    >
      {ratings ? (
        <div className="flex flex-col gap-4">
          <Card>
            <div className="flex items-center gap-4">
              <Star aria-hidden="true" className="size-8 fill-current text-tone-progress-ink" />
              <div className="flex flex-col">
                <Text variant="title2">
                  {ratings.avg.toFixed(1)}{' '}
                  <span className="text-body text-muted-foreground">of 5</span>
                </Text>
                <Text tone="muted">{plural(ratings.count, 'review')}</Text>
              </div>
            </div>
          </Card>
          <Card padding="sm">
            <ul className="flex flex-col divide-y divide-border">
              {ratings.recent.map((review) => (
                <li
                  key={`${review.createdAt}-${review.residentName}-${review.rating}`}
                  className="flex flex-col gap-1 py-3"
                >
                  <div className="flex items-center justify-between gap-3">
                    <Text variant="bodyStrong">{review.residentName}</Text>
                    <Badge tone="neutral">{review.rating.toFixed(0)} of 5</Badge>
                  </div>
                  {review.comment ? <Text>{review.comment}</Text> : null}
                  <Text variant="caption" tone="muted">
                    {dayLabel(review.createdAt)}
                  </Text>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      ) : null}
    </AsyncState>
  );
}

function AppointmentsPanel({ id }: { id: string }) {
  const query = useQuery<DoctorAppointment[]>({
    queryKey: ['doctor-appointments', id],
    queryFn: () =>
      api.get<DoctorAppointment[]>(`/medical/admin/medical/appointments?doctorId=${id}`),
  });
  return (
    <AsyncState
      state={resolveAsyncState(query)}
      loading={LOADING}
      onRetry={() => void query.refetch()}
      empty={{
        icon: <Calendar aria-hidden="true" />,
        title: 'No appointments yet',
        body: 'This doctor’s bookings will appear here.',
      }}
    >
      <DataTable
        caption="Appointments"
        density="compact"
        columns={APPT_COLUMNS}
        rows={query.data ?? []}
        rowKey={(a) => a.id}
      />
    </AsyncState>
  );
}

export default function DoctorDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [tab, setTab] = useState<Tab>('schedule');

  const query = useQuery<Doctor>({
    queryKey: ['doctor', id],
    queryFn: () => api.get<Doctor>(`/medical/doctors/${id}`),
  });
  const { data: doctor, error } = query;
  const notFound = /not found/i.test(error?.message ?? '');

  const back = (
    <TextLink asChild>
      <Link href="/medical/doctors">
        <ArrowLeft aria-hidden="true" className="size-5" />
        Doctors
      </Link>
    </TextLink>
  );

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title={doctor?.name ?? 'Doctor'}
        description={
          doctor
            ? [doctor.designation, doctor.specialty, doctor.qualifications]
                .filter(Boolean)
                .join(' · ')
            : undefined
        }
        back={back}
      />
      {notFound ? (
        <EmptyState
          title="Doctor not found"
          body="This doctor may have been removed. Go back to the list of doctors."
        />
      ) : (
        <AsyncState
          state={resolveAsyncState(query, { isEmpty: () => false })}
          loading={<Skeleton height={200} />}
          onRetry={() => void query.refetch()}
          empty={{ title: 'Doctor not found' }}
        >
          {doctor ? (
            <Tabs<Tab>
              accessibilityLabel={doctor.name}
              value={tab}
              onChange={setTab}
              items={[
                { value: 'schedule', label: 'Schedule', content: <ScheduleCard doctor={doctor} /> },
                {
                  value: 'appointments',
                  label: 'Appointments',
                  content: <AppointmentsPanel id={id} />,
                },
                { value: 'ratings', label: 'Ratings', content: <RatingsPanel id={id} /> },
              ]}
            />
          ) : null}
        </AsyncState>
      )}
    </div>
  );
}
