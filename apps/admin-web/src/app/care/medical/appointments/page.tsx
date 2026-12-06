'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Star } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import {
  Badge,
  Button,
  Card,
  EmptyState,
  ErrorState,
  SegmentedControl,
  Skeleton,
  StatusChip,
  Text,
  showToast,
} from '@marzi/ui-web';

import { CareHeader } from '@/components/care/chrome';
import { careApi } from '@/lib/care-api';
import {
  bookAgainHref,
  fmtDateTime,
  isUpcoming,
  statusMeta,
  type Appointment,
} from '@/lib/care-medical';

import { CancelAppointmentDialog, RateAppointmentDialog } from '../_components';

type Tab = 'all' | 'upcoming' | 'past';

const TABS: { value: Tab; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past' },
];

async function fetchAppointments(): Promise<Appointment[]> {
  try {
    return await careApi.get<Appointment[]>('/medical/appointments/mine');
  } catch (err) {
    // Older backends only have the unscoped list.
    console.warn('[care] /medical/appointments/mine failed, trying the list', err);
    return careApi.get<Appointment[]>('/medical/appointments');
  }
}

/**
 * The details open the appointment; its actions are buttons beneath them,
 * so no control sits inside another.
 */
function AppointmentCard({
  apt,
  onCancel,
  onRate,
}: {
  apt: Appointment;
  onCancel: (apt: Appointment) => void;
  onRate: (apt: Appointment) => void;
}) {
  const router = useRouter();
  const meta = statusMeta(apt.status);
  const upcoming = isUpcoming(apt.status);
  const canRate = apt.status === 'COMPLETED' && typeof apt.rating !== 'number';
  const doctor = apt.doctor?.name ? `Dr. ${apt.doctor.name}` : 'Appointment';

  let actions: React.ReactNode;
  if (upcoming) {
    actions = (
      <>
        <Button
          tone="outline"
          fullWidth
          accessibilityLabel={`Cancel the appointment with ${doctor}`}
          onPress={() => onCancel(apt)}
        >
          Cancel
        </Button>
        <Button
          fullWidth
          accessibilityLabel={`Reschedule the appointment with ${doctor}`}
          onPress={() => router.push(`/care/medical/appointments/${apt.id}?reschedule=1`)}
        >
          Reschedule
        </Button>
      </>
    );
  } else {
    actions = (
      <>
        {canRate && (
          <Button tone="outline" fullWidth onPress={() => onRate(apt)}>
            Rate visit
          </Button>
        )}
        <Button
          tone={canRate ? 'primary' : 'outline'}
          fullWidth
          onPress={() => router.push(bookAgainHref(apt))}
        >
          Book again
        </Button>
      </>
    );
  }

  return (
    <Card className="flex flex-col gap-3">
      <Link
        href={`/care/medical/appointments/${apt.id}`}
        className="-m-2 flex flex-col gap-1 rounded-control p-2 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex items-start justify-between gap-2">
          <Text as="span" variant="bodyStrong">
            {doctor}
          </Text>
          <span className="flex shrink-0 items-center gap-1.5">
            <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
            {typeof apt.rating === 'number' && (
              <Badge tone="success">
                <Star aria-hidden="true" className="size-3 fill-current" />
                {apt.rating}
                <span className="sr-only"> out of 5</span>
              </Badge>
            )}
          </span>
        </span>
        <Text as="span" variant="body" tone="muted" className="inline-flex items-center gap-1.5">
          <CalendarDays aria-hidden="true" className="size-4 shrink-0" />
          {fmtDateTime(apt.date, apt.timeSlot)}
        </Text>
        {(apt.reason || apt.notes) && (
          <Text as="span" variant="body" numberOfLines={2}>
            {apt.reason ?? apt.notes}
          </Text>
        )}
      </Link>
      <div className="flex gap-2">{actions}</div>
    </Card>
  );
}

export default function AppointmentHistory() {
  const router = useRouter();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('all');
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [rateTarget, setRateTarget] = useState<Appointment | null>(null);

  const {
    data: appointments,
    isLoading,
    isError,
    refetch,
  } = useQuery<Appointment[]>({
    queryKey: ['medical', 'appointments'],
    queryFn: fetchAppointments,
  });

  const cancel = useMutation({
    mutationFn: (v: { id: string; reason: string; comment?: string }) =>
      careApi.patch(`/medical/appointments/${v.id}/cancel`, {
        reason: v.reason,
        comment: v.comment,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medical', 'appointments'] });
      setCancelTarget(null);
      showToast({ message: 'Appointment cancelled', tone: 'success' });
    },
    onError: (e: Error) =>
      showToast({ message: e.message || 'We couldn’t cancel it. Try again.', tone: 'danger' }),
  });

  const rate = useMutation({
    mutationFn: (v: { id: string; rating: number; comment?: string }) =>
      careApi.post(`/medical/appointments/${v.id}/rate`, {
        rating: v.rating,
        comment: v.comment,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medical', 'appointments'] });
      setRateTarget(null);
      showToast({ message: 'Thank you for your rating', tone: 'success' });
    },
    onError: (e: Error) =>
      showToast({ message: e.message || 'We couldn’t send that. Try again.', tone: 'danger' }),
  });

  const items = appointments ?? [];
  const shown = items.filter((a) => {
    if (tab === 'all') return true;
    return tab === 'upcoming' ? isUpcoming(a.status) : !isUpcoming(a.status);
  });

  let body: React.ReactNode;
  if (isLoading) {
    body = (
      <div className="flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} height={152} radius={16} />
        ))}
      </div>
    );
  } else if (isError) {
    body = (
      <ErrorState
        title="We couldn’t load your appointments"
        body="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    );
  } else if (items.length === 0) {
    body = (
      <EmptyState
        icon={<CalendarDays />}
        title="No appointments yet"
        body="Book a visit and it will show up here."
        action={{ label: 'Book an appointment', onPress: () => router.push('/care/medical/book') }}
      />
    );
  } else {
    body = (
      <div className="flex flex-col gap-4">
        <SegmentedControl accessibilityLabel="Show" options={TABS} value={tab} onChange={setTab} />
        {shown.length === 0 ? (
          <EmptyState
            title={tab === 'upcoming' ? 'Nothing coming up' : 'No past visits'}
            body={
              tab === 'upcoming'
                ? 'Book a visit and it will show up here.'
                : 'Visits you have been to will show up here.'
            }
          />
        ) : (
          <ul className="flex flex-col gap-3">
            {shown.map((apt) => (
              <li key={apt.id}>
                <AppointmentCard apt={apt} onCancel={setCancelTarget} onRate={setRateTarget} />
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return (
    <>
      <CareHeader title="My appointments" back />
      <main className="px-4 pb-28 pt-4">{body}</main>

      <CancelAppointmentDialog
        open={!!cancelTarget}
        pending={cancel.isPending}
        onClose={() => setCancelTarget(null)}
        onConfirm={(b) => cancelTarget && cancel.mutate({ id: cancelTarget.id, ...b })}
      />
      <RateAppointmentDialog
        open={!!rateTarget}
        pending={rate.isPending}
        onClose={() => setRateTarget(null)}
        onConfirm={(b) => rateTarget && rate.mutate({ id: rateTarget.id, ...b })}
      />
    </>
  );
}
