'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CalendarDays,
  CheckCircle2,
  XCircle,
  Clock,
  Stethoscope,
  AlertCircle,
  Check,
  History,
} from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { CareHeader } from '@/components/care/chrome';
import {
  Button,
  EmptyState,
  StatusPill,
  Modal,
  Field,
  Textarea,
  cn,
} from '@/components/primitives';
import { careApi } from '@/lib/care-api';

import {
  type Appointment,
  type Slot,
  statusMeta,
  isUpcoming,
  fmtDateTime,
  getDateOptions,
  filterPastTimeSlots,
  doctorSpeciality,
  StarRating,
} from '../../_components';

const CANCEL_REASONS = [
  'Booked by mistake',
  'Feeling better now',
  'Appointment not needed',
  "Can't make this time",
];

/** Build an ISO datetime from a YYYY-MM-DD date and an "HH:MM AM/PM" slot. */
function toStartIso(date: string, slot: string): string {
  const d = new Date(date);
  const m = slot.match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
  if (m) {
    let hours = parseInt(m[1], 10);
    const minutes = parseInt(m[2], 10);
    const meridiem = m[3]?.toUpperCase();
    if (meridiem === 'PM' && hours < 12) hours += 12;
    if (meridiem === 'AM' && hours === 12) hours = 0;
    d.setHours(hours, minutes, 0, 0);
  }
  return d.toISOString();
}

export default function AppointmentDetail() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const qc = useQueryClient();
  const id = params?.id;

  const [showCancel, setShowCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState<string | null>(null);
  const [cancelComment, setCancelComment] = useState('');

  const [showRate, setShowRate] = useState(false);
  const [rating, setRating] = useState(0);
  const [ratingComment, setRatingComment] = useState('');

  const [showReschedule, setShowReschedule] = useState(false);
  const dateOptions = useMemo(() => getDateOptions(), []);
  const [rDate, setRDate] = useState(dateOptions[0].value);
  const [rSlot, setRSlot] = useState<string | null>(null);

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

  const { data: slots, isLoading: loadingSlots } = useQuery<Slot[]>({
    queryKey: ['medical', 'slots', apt?.doctorId, rDate, 'reschedule'],
    queryFn: () => careApi.get<Slot[]>(`/medical/slots?doctorId=${apt?.doctorId}&date=${rDate}`),
    enabled: showReschedule && !!apt?.doctorId,
  });

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['medical', 'appointment', id] });
    qc.invalidateQueries({ queryKey: ['medical', 'appointments'] });
  };

  const cancelMutation = useMutation({
    mutationFn: () =>
      careApi.patch(`/medical/appointments/${id}/cancel`, {
        reason: cancelReason ?? undefined,
        comment: cancelComment.trim() || undefined,
      }),
    onSuccess: () => {
      invalidate();
      setShowCancel(false);
      toast.success('Appointment cancelled');
    },
    onError: (e: Error) => toast.error(e.message || 'Could not cancel'),
  });

  const rateMutation = useMutation({
    mutationFn: () =>
      careApi.post(`/medical/appointments/${id}/rate`, {
        rating,
        comment: ratingComment.trim() || undefined,
      }),
    onSuccess: () => {
      invalidate();
      setShowRate(false);
      toast.success('Thanks for your feedback');
    },
    onError: (e: Error) => toast.error(e.message || 'Could not submit rating'),
  });

  const rescheduleMutation = useMutation({
    mutationFn: () => {
      const start = rSlot ? toStartIso(rDate, rSlot) : undefined;
      return careApi.patch(`/medical/appointments/${id}/reschedule`, {
        date: rDate,
        timeSlot: rSlot,
        start,
        slotId: rSlot,
      });
    },
    onSuccess: () => {
      invalidate();
      setShowReschedule(false);
      setRSlot(null);
      toast.success('Appointment rescheduled');
    },
    onError: (e: Error) => toast.error(e.message || 'Could not reschedule'),
  });

  const historyBtn = (
    <button
      onClick={() => router.push('/care/medical/appointments')}
      aria-label="Appointment history"
      className="flex h-9 w-9 items-center justify-center rounded-full text-gray-700 transition-colors hover:bg-gray-100 active:bg-gray-200"
    >
      <History className="h-5 w-5" />
    </button>
  );

  if (isLoading) {
    return (
      <>
        <CareHeader title="Appointment details" back right={historyBtn} />
        <main className="space-y-3 px-4 pt-4">
          <div className="h-40 animate-pulse rounded-2xl border border-gray-100 bg-white shadow-sm" />
          <div className="h-28 animate-pulse rounded-2xl border border-gray-100 bg-white shadow-sm" />
        </main>
      </>
    );
  }

  if (isError || !apt) {
    return (
      <>
        <CareHeader title="Appointment details" back right={historyBtn} />
        <main className="px-4 pt-4">
          <EmptyState
            icon={<AlertCircle className="h-5 w-5" />}
            title="Couldn't load appointment"
            description="Something went wrong. Please try again."
            action={
              <Button variant="primary" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        </main>
      </>
    );
  }

  const meta = statusMeta(apt.status);
  const isCancelled = apt.status === 'CANCELLED';
  const isDone = apt.status === 'COMPLETED' || apt.status === 'NO_SHOW';
  const booked = isUpcoming(apt.status);
  const alreadyRated = typeof apt.rating === 'number';

  const beacon = isCancelled
    ? { Icon: XCircle, ring: 'bg-red-50', color: 'text-red-600' }
    : isDone
      ? { Icon: CheckCircle2, ring: 'bg-emerald-50', color: 'text-emerald-600' }
      : { Icon: Clock, ring: 'bg-primary-50', color: 'text-primary-600' };

  const title = isCancelled
    ? 'Appointment cancelled'
    : isDone
      ? 'Appointment completed'
      : 'Appointment booked';
  const subtitle = isCancelled
    ? 'Your doctor has been notified.'
    : isDone
      ? 'Your appointment has been completed.'
      : 'Your appointment is confirmed.';

  const visibleSlots = slots ? filterPastTimeSlots(slots, rDate) : [];

  return (
    <>
      <CareHeader title="Appointment details" back right={historyBtn} />
      <main className="px-4 pb-32 pt-4">
        {/* Status beacon */}
        <div className="flex flex-col items-center py-4 text-center">
          <div
            className={cn('flex h-20 w-20 items-center justify-center rounded-full', beacon.ring)}
          >
            <beacon.Icon className={cn('h-10 w-10', beacon.color)} />
          </div>
          <h2 className="mt-3 text-[18px] font-semibold text-gray-950">{title}</h2>
          <p className="mt-1 text-[13px] text-gray-500">{subtitle}</p>
        </div>

        {/* Booking details */}
        <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-[14px] font-semibold text-gray-950">Booking details</h3>
            <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
          </div>

          {apt.doctor?.name && (
            <div className="mb-4 flex items-center gap-3 border-b border-gray-100 pb-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
                <Stethoscope className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[14px] font-semibold text-gray-950">
                  Dr. {apt.doctor.name}
                </p>
                {doctorSpeciality(apt.doctor) && (
                  <p className="truncate text-[12px] text-gray-500">
                    {doctorSpeciality(apt.doctor)}
                  </p>
                )}
              </div>
            </div>
          )}

          <dl className="space-y-3">
            <div className="flex items-start justify-between gap-4">
              <dt className="shrink-0 text-[13px] text-gray-500">Date &amp; time</dt>
              <dd className="text-right text-[13px] font-semibold text-gray-950">
                {fmtDateTime(apt.date, apt.timeSlot)}
              </dd>
            </div>
            {apt.reason && (
              <div className="flex items-start justify-between gap-4">
                <dt className="shrink-0 text-[13px] text-gray-500">Reason</dt>
                <dd className="text-right text-[13px] font-semibold text-gray-950">{apt.reason}</dd>
              </div>
            )}
            {alreadyRated && (
              <div className="flex items-start justify-between gap-4">
                <dt className="shrink-0 text-[13px] text-gray-500">Your rating</dt>
                <dd className="text-right text-[13px] font-semibold text-gray-950">
                  {apt.rating} / 5
                </dd>
              </div>
            )}
          </dl>

          {apt.notes && (
            <div className="mt-4 border-t border-gray-100 pt-4">
              <p className="mb-1 text-[13px] text-gray-500">Notes for doctor</p>
              <p className="text-[14px] leading-relaxed text-gray-800">{apt.notes}</p>
            </div>
          )}
        </div>
      </main>

      {/* Sticky footer actions */}
      <div className="sticky bottom-0 z-10 space-y-2.5 border-t border-gray-100 bg-white/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur">
        {booked ? (
          <>
            <Button
              variant="primary"
              fullWidth
              className="h-12 rounded-xl"
              onClick={() => {
                setRSlot(null);
                setShowReschedule(true);
              }}
            >
              Reschedule appointment
            </Button>
            <Button
              variant="ghost"
              fullWidth
              className="h-12 rounded-xl text-red-600 hover:bg-red-50"
              onClick={() => setShowCancel(true)}
            >
              Cancel appointment
            </Button>
          </>
        ) : isDone ? (
          <>
            {!alreadyRated && (
              <Button
                variant="primary"
                fullWidth
                className="h-12 rounded-xl"
                onClick={() => setShowRate(true)}
              >
                Rate experience
              </Button>
            )}
            <Button
              variant={alreadyRated ? 'primary' : 'secondary'}
              fullWidth
              className="h-12 rounded-xl"
              leadingIcon={<CalendarDays className="h-4 w-4" />}
              onClick={() =>
                router.push(
                  apt.doctorId
                    ? `/care/medical/book?doctorId=${apt.doctorId}`
                    : '/care/medical/book',
                )
              }
            >
              Book again
            </Button>
          </>
        ) : (
          <Button
            variant="primary"
            fullWidth
            className="h-12 rounded-xl"
            leadingIcon={<CalendarDays className="h-4 w-4" />}
            onClick={() =>
              router.push(
                apt.doctorId ? `/care/medical/book?doctorId=${apt.doctorId}` : '/care/medical/book',
              )
            }
          >
            Book again
          </Button>
        )}
      </div>

      {/* Cancel modal */}
      <Modal
        open={showCancel}
        onClose={() => setShowCancel(false)}
        title="Cancel appointment?"
        description="Please select a reason for cancellation."
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowCancel(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              disabled={!cancelReason}
              loading={cancelMutation.isPending}
              onClick={() => cancelMutation.mutate()}
            >
              Yes, cancel
            </Button>
          </>
        }
      >
        <div className="space-y-2">
          {CANCEL_REASONS.map((reason) => {
            const selected = cancelReason === reason;
            return (
              <button
                key={reason}
                type="button"
                onClick={() => setCancelReason(reason)}
                className={cn(
                  'flex h-11 w-full items-center justify-between rounded-xl border px-4 text-left text-[14px] transition-colors',
                  selected
                    ? 'border-gray-900 bg-white font-semibold text-gray-950'
                    : 'border-transparent bg-gray-50 text-gray-700 hover:bg-gray-100',
                )}
              >
                {reason}
                {selected && <Check className="h-4 w-4" />}
              </button>
            );
          })}
        </div>
        <div className="mt-4">
          <Field label="Additional comments" hint="Optional">
            <Textarea
              value={cancelComment}
              onChange={(e) => setCancelComment(e.target.value)}
              placeholder="Describe why you're cancelling…"
              maxLength={500}
              rows={3}
            />
          </Field>
        </div>
      </Modal>

      {/* Rate modal */}
      <Modal
        open={showRate}
        onClose={() => setShowRate(false)}
        title="Rate your experience"
        description="Your feedback is very valuable to us."
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowRate(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={rating === 0}
              loading={rateMutation.isPending}
              onClick={() => rateMutation.mutate()}
            >
              Submit feedback
            </Button>
          </>
        }
      >
        <div className="mb-4 flex justify-center">
          <StarRating value={rating} onChange={setRating} />
        </div>
        <Field label="Write a review" hint="Optional">
          <Textarea
            value={ratingComment}
            onChange={(e) => setRatingComment(e.target.value)}
            placeholder="What did you like the most?"
            maxLength={1000}
            rows={3}
          />
        </Field>
      </Modal>

      {/* Reschedule modal */}
      <Modal
        open={showReschedule}
        onClose={() => setShowReschedule(false)}
        title="Reschedule appointment"
        description="Pick a new date and time."
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowReschedule(false)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={!rSlot}
              loading={rescheduleMutation.isPending}
              onClick={() => rescheduleMutation.mutate()}
            >
              Confirm reschedule
            </Button>
          </>
        }
      >
        {!apt.doctorId ? (
          <div className="space-y-3">
            <p className="text-[13px] text-gray-500">
              We couldn&apos;t determine slots for this booking. You can book a fresh appointment
              instead.
            </p>
            <Button
              variant="secondary"
              fullWidth
              onClick={() => {
                setShowReschedule(false);
                router.push('/care/medical/book');
              }}
            >
              Go to booking
            </Button>
          </div>
        ) : (
          <>
            {/* Date strip */}
            <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
              {dateOptions.map((opt) => {
                const selected = rDate === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setRDate(opt.value);
                      setRSlot(null);
                    }}
                    className={cn(
                      'flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-xl border transition-colors',
                      selected
                        ? 'border-primary-500 bg-white ring-1 ring-primary-500'
                        : 'border-gray-100 bg-gray-50 hover:bg-gray-100',
                    )}
                  >
                    <span
                      className={cn(
                        'text-[11px] font-medium',
                        selected ? 'text-primary-700' : 'text-gray-500',
                      )}
                    >
                      {opt.label}
                    </span>
                    <span
                      className={cn(
                        'text-[16px] font-semibold',
                        selected ? 'text-primary-700' : 'text-gray-950',
                      )}
                    >
                      {opt.day}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Slots */}
            {loadingSlots ? (
              <div className="flex flex-wrap gap-2">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="h-10 w-24 animate-pulse rounded-lg bg-gray-100" />
                ))}
              </div>
            ) : !visibleSlots.length ? (
              <div className="rounded-xl border border-gray-100 bg-gray-50 p-4 text-center text-[13px] text-gray-500">
                No slots available for this date
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                {visibleSlots.map((slot) => {
                  const selected = rSlot === slot.timeSlot;
                  return (
                    <button
                      key={slot.timeSlot}
                      type="button"
                      disabled={!slot.available}
                      onClick={() => slot.available && setRSlot(slot.timeSlot)}
                      className={cn(
                        'h-10 min-w-[6rem] rounded-lg border px-3 text-[13px] font-medium transition-colors',
                        selected
                          ? 'border-primary-500 bg-white text-primary-700 ring-1 ring-primary-500'
                          : slot.available
                            ? 'border-gray-200 bg-gray-50 text-gray-900 hover:bg-gray-100'
                            : 'cursor-not-allowed border-gray-100 bg-gray-100 text-gray-400',
                      )}
                    >
                      {slot.timeSlot}
                    </button>
                  );
                })}
              </div>
            )}
          </>
        )}
      </Modal>
    </>
  );
}
