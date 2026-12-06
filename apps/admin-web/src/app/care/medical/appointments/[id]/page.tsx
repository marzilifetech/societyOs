'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, CheckCircle2, Clock, History, MinusCircle, XCircle } from 'lucide-react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';

import {
  Button,
  Card,
  Dialog,
  ErrorState,
  Heading,
  IconButton,
  Skeleton,
  StatusChip,
  Text,
  cn,
  showToast,
} from '@marzi/ui-web';

import { CareFooter, CareHeader } from '@/components/care/chrome';
import { careApi } from '@/lib/care-api';
import {
  appointmentSummary,
  bookAgainHref,
  dateOptions,
  doctorSpeciality,
  fmtDateTime,
  isUpcoming,
  removePastSlots,
  statusMeta,
  toStartIso,
  type Appointment,
  type AppointmentStatus,
  type Slot,
} from '@/lib/care-medical';

import {
  CancelAppointmentDialog,
  DayStrip,
  DoctorAvatar,
  RateAppointmentDialog,
  SlotGrid,
} from '../../_components';

const OUTCOME_ICON: Record<AppointmentStatus, React.ComponentType<{ className?: string }>> = {
  BOOKED: Clock,
  CONFIRMED: Clock,
  COMPLETED: CheckCircle2,
  CANCELLED: XCircle,
  NO_SHOW: MinusCircle,
};

const TONE_SURFACE = {
  info: 'bg-tone-info text-tone-info-ink',
  progress: 'bg-tone-progress text-tone-progress-ink',
  success: 'bg-tone-success text-tone-success-ink',
  warning: 'bg-tone-warning text-tone-warning-ink',
  danger: 'bg-tone-danger text-tone-danger-ink',
  neutral: 'bg-tone-neutral text-tone-neutral-ink',
} as const;

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <Text as="dt" variant="body" tone="muted" className="shrink-0">
        {label}
      </Text>
      <Text as="dd" variant="bodyStrong" className="text-balance text-right">
        {children}
      </Text>
    </div>
  );
}

function Details({ apt }: { apt: Appointment }) {
  const meta = statusMeta(apt.status);
  const summary = appointmentSummary(apt.status);
  const Icon = OUTCOME_ICON[apt.status] ?? Clock;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col items-center gap-1 py-4 text-center">
        <span
          aria-hidden="true"
          className={cn(
            'mb-2 flex size-20 items-center justify-center rounded-full [&_svg]:size-10',
            TONE_SURFACE[summary.tone],
          )}
        >
          <Icon />
        </span>
        <Heading level={2} className="text-title-3">
          {summary.title}
        </Heading>
        <Text variant="body" tone="muted">
          {summary.body}
        </Text>
      </div>

      <Card padding="lg" className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <Heading level={3} className="text-headline">
            Booking details
          </Heading>
          <StatusChip tone={meta.tone}>{meta.label}</StatusChip>
        </div>

        {apt.doctor?.name && (
          <div className="flex items-center gap-3 border-b border-border pb-4">
            <DoctorAvatar />
            <div className="flex min-w-0 flex-col">
              <Text variant="bodyStrong">Dr. {apt.doctor.name}</Text>
              {doctorSpeciality(apt.doctor) && (
                <Text variant="caption" tone="muted">
                  {doctorSpeciality(apt.doctor)}
                </Text>
              )}
            </div>
          </div>
        )}

        <dl className="flex flex-col gap-3">
          <Row label="Date and time">{fmtDateTime(apt.date, apt.timeSlot)}</Row>
          {apt.reason && <Row label="Reason">{apt.reason}</Row>}
          {typeof apt.rating === 'number' && <Row label="Your rating">{apt.rating} out of 5</Row>}
        </dl>

        {apt.notes && (
          <div className="flex flex-col gap-1 border-t border-border pt-4">
            <Text variant="body" tone="muted">
              Notes for the doctor
            </Text>
            <Text variant="body">{apt.notes}</Text>
          </div>
        )}
      </Card>
    </div>
  );
}

function RescheduleDialog({
  apt,
  open,
  pending,
  onClose,
  onConfirm,
}: {
  apt: Appointment;
  open: boolean;
  pending: boolean;
  onClose: () => void;
  onConfirm: (date: string, slot: string) => void;
}) {
  const router = useRouter();
  const days = useMemo(() => dateOptions(new Date()), []);
  const [date, setDate] = useState(days[0].value);
  const [slot, setSlot] = useState<string | null>(null);

  const { data: slots, isLoading } = useQuery<Slot[]>({
    queryKey: ['medical', 'slots', apt.doctorId, date, 'reschedule'],
    queryFn: () => careApi.get<Slot[]>(`/medical/slots?doctorId=${apt.doctorId}&date=${date}`),
    enabled: open && !!apt.doctorId,
  });

  if (!apt.doctorId) {
    return (
      <Dialog
        open={open}
        onClose={onClose}
        title="Choose a new time"
        description="We can’t find the open times for this booking. You can book a new appointment instead."
        footer={
          <>
            <Button onPress={() => router.push('/care/medical/book')}>
              Book a new appointment
            </Button>
            <Button tone="ghost" onPress={onClose}>
              Close
            </Button>
          </>
        }
      />
    );
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Choose a new time"
      description="Pick a day, then a time."
      footer={
        <>
          <Button disabled={!slot} loading={pending} onPress={() => slot && onConfirm(date, slot)}>
            Move appointment
          </Button>
          <Button tone="ghost" onPress={onClose}>
            Keep current time
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <DayStrip
          options={days}
          value={date}
          onChange={(d) => {
            setDate(d);
            setSlot(null);
          }}
        />
        <SlotGrid
          slots={slots ? removePastSlots(slots, date, new Date()) : []}
          loading={isLoading}
          value={slot}
          onChange={setSlot}
        />
      </div>
    </Dialog>
  );
}

function AppointmentDetail() {
  const params = useParams<{ id: string }>();
  const search = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();
  const id = params?.id;

  const [showCancel, setShowCancel] = useState(false);
  const [showRate, setShowRate] = useState(false);
  // "Reschedule" on the list opens this page with the picker already up.
  const [showReschedule, setShowReschedule] = useState(search.get('reschedule') === '1');

  const {
    data: apt,
    isLoading,
    isError,
    refetch,
  } = useQuery<Appointment>({
    queryKey: ['medical', 'appointment', id],
    queryFn: () => careApi.get<Appointment>(`/medical/appointments/${id}`),
    enabled: !!id,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['medical', 'appointment', id] });
    qc.invalidateQueries({ queryKey: ['medical', 'appointments'] });
  };
  const failed = (fallback: string) => (e: Error) =>
    showToast({ message: e.message || fallback, tone: 'danger' });

  const cancel = useMutation({
    mutationFn: (b: { reason: string; comment?: string }) =>
      careApi.patch(`/medical/appointments/${id}/cancel`, b),
    onSuccess: () => {
      invalidate();
      setShowCancel(false);
      showToast({ message: 'Appointment cancelled', tone: 'success' });
    },
    onError: failed('We couldn’t cancel it. Try again.'),
  });

  const rate = useMutation({
    mutationFn: (b: { rating: number; comment?: string }) =>
      careApi.post(`/medical/appointments/${id}/rate`, b),
    onSuccess: () => {
      invalidate();
      setShowRate(false);
      showToast({ message: 'Thank you for your rating', tone: 'success' });
    },
    onError: failed('We couldn’t send that. Try again.'),
  });

  const reschedule = useMutation({
    mutationFn: (v: { date: string; slot: string }) =>
      careApi.patch(`/medical/appointments/${id}/reschedule`, {
        date: v.date,
        timeSlot: v.slot,
        start: toStartIso(v.date, v.slot),
        slotId: v.slot,
      }),
    onSuccess: () => {
      invalidate();
      setShowReschedule(false);
      showToast({ message: 'Appointment moved', tone: 'success' });
    },
    onError: failed('We couldn’t move it. Try again.'),
  });

  const history = (
    <IconButton
      icon={<History />}
      accessibilityLabel="All my appointments"
      onPress={() => router.push('/care/medical/appointments')}
    />
  );

  let body: React.ReactNode;
  if (isLoading) {
    body = (
      <div className="flex flex-col gap-3">
        <Skeleton height={160} radius={16} />
        <Skeleton height={200} radius={16} />
      </div>
    );
  } else if (isError || !apt) {
    body = (
      <ErrorState
        title="We couldn’t load this appointment"
        body="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    );
  } else {
    body = <Details apt={apt} />;
  }

  let footer: React.ReactNode = null;
  if (apt && isUpcoming(apt.status)) {
    footer = (
      <>
        <Button size="lg" fullWidth onPress={() => setShowReschedule(true)}>
          Reschedule
        </Button>
        <Button size="lg" tone="ghost" fullWidth onPress={() => setShowCancel(true)}>
          Cancel appointment
        </Button>
      </>
    );
  } else if (apt) {
    const canRate = apt.status === 'COMPLETED' && typeof apt.rating !== 'number';
    footer = (
      <>
        {canRate && (
          <Button size="lg" fullWidth onPress={() => setShowRate(true)}>
            Rate this visit
          </Button>
        )}
        <Button
          size="lg"
          tone={canRate ? 'outline' : 'primary'}
          fullWidth
          icon={<CalendarDays />}
          onPress={() => router.push(bookAgainHref(apt))}
        >
          Book again
        </Button>
      </>
    );
  }

  return (
    <>
      <CareHeader title="Appointment" back right={history} />
      <main className="px-4 pb-8 pt-4">{body}</main>
      {footer && <CareFooter>{footer}</CareFooter>}

      {apt && (
        <>
          <CancelAppointmentDialog
            open={showCancel}
            pending={cancel.isPending}
            onClose={() => setShowCancel(false)}
            onConfirm={(b) => cancel.mutate(b)}
          />
          <RateAppointmentDialog
            open={showRate}
            pending={rate.isPending}
            onClose={() => setShowRate(false)}
            onConfirm={(b) => rate.mutate(b)}
          />
          <RescheduleDialog
            apt={apt}
            open={showReschedule && isUpcoming(apt.status)}
            pending={reschedule.isPending}
            onClose={() => setShowReschedule(false)}
            onConfirm={(date, slot) => reschedule.mutate({ date, slot })}
          />
        </>
      )}
    </>
  );
}

export default function AppointmentDetailPage() {
  return (
    <Suspense fallback={<CareHeader title="Appointment" back />}>
      <AppointmentDetail />
    </Suspense>
  );
}
