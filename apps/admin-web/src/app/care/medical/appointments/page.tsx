'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CalendarDays, Star, AlertCircle, Check } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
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

import { type Appointment, statusMeta, isUpcoming, fmtDateTime, StarRating } from '../_components';

type Tab = 'all' | 'upcoming' | 'past';

const CANCEL_REASONS = [
  'Booked by mistake',
  'Feeling better now',
  'Appointment not needed',
  "Can't make this time",
];

async function fetchAppointments(): Promise<Appointment[]> {
  try {
    return await careApi.get<Appointment[]>('/medical/appointments/mine');
  } catch {
    return careApi.get<Appointment[]>('/medical/appointments');
  }
}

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
  const done = apt.status === 'COMPLETED';
  const go = () => router.push(`/care/medical/appointments/${apt.id}`);

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={go}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          go();
        }
      }}
      className="cursor-pointer rounded-2xl border border-gray-100 bg-white p-4 shadow-sm transition-colors active:bg-gray-50"
    >
      <div className="mb-1.5 flex items-start justify-between gap-2">
        <p className="text-[15px] font-semibold text-gray-950">
          Dr. {apt.doctor?.name ?? 'Appointment'}
        </p>
        <div className="flex shrink-0 items-center gap-1.5">
          <StatusPill tone={meta.tone}>{meta.label}</StatusPill>
          {done && typeof apt.rating === 'number' && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700">
              <Star className="h-3 w-3 fill-emerald-500 text-emerald-500" />
              {apt.rating}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 text-[13px] text-gray-500">
        <CalendarDays className="h-3.5 w-3.5" />
        {fmtDateTime(apt.date, apt.timeSlot)}
      </div>

      {(apt.reason || apt.notes) && (
        <p className="mt-1.5 truncate text-[13px] text-gray-600">{apt.reason ?? apt.notes}</p>
      )}

      {/* Actions */}
      {upcoming ? (
        <div className="mt-3 flex gap-2.5">
          <Button
            variant="secondary"
            fullWidth
            className="h-11 rounded-xl border-red-200 text-red-600 hover:border-red-300 hover:bg-red-50"
            onClick={(e) => {
              e.stopPropagation();
              onCancel(apt);
            }}
          >
            Cancel
          </Button>
          <Button
            variant="primary"
            fullWidth
            className="h-11 rounded-xl"
            onClick={(e) => {
              e.stopPropagation();
              router.push(`/care/medical/appointments/${apt.id}`);
            }}
          >
            Reschedule
          </Button>
        </div>
      ) : done ? (
        <div className="mt-3 flex gap-2.5">
          {typeof apt.rating !== 'number' && (
            <Button
              variant="secondary"
              fullWidth
              className="h-11 rounded-xl"
              onClick={(e) => {
                e.stopPropagation();
                onRate(apt);
              }}
            >
              Rate
            </Button>
          )}
          <Button
            variant="primary"
            fullWidth
            className="h-11 rounded-xl"
            onClick={(e) => {
              e.stopPropagation();
              router.push(
                apt.doctorId ? `/care/medical/book?doctorId=${apt.doctorId}` : '/care/medical/book',
              );
            }}
          >
            Book again
          </Button>
        </div>
      ) : (
        <Button
          variant="secondary"
          fullWidth
          className="mt-3 h-11 rounded-xl"
          onClick={(e) => {
            e.stopPropagation();
            router.push(
              apt.doctorId ? `/care/medical/book?doctorId=${apt.doctorId}` : '/care/medical/book',
            );
          }}
        >
          Book again
        </Button>
      )}
    </div>
  );
}

export default function AppointmentHistory() {
  const router = useRouter();
  const qc = useQueryClient();
  const [tab, setTab] = useState<Tab>('all');

  // Cancel modal
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [cancelReason, setCancelReason] = useState<string | null>(null);
  const [cancelComment, setCancelComment] = useState('');

  // Rate modal
  const [rateTarget, setRateTarget] = useState<Appointment | null>(null);
  const [rating, setRating] = useState(0);
  const [ratingComment, setRatingComment] = useState('');

  const {
    data: appointments,
    isLoading,
    isError,
    refetch,
  } = useQuery<Appointment[]>({
    queryKey: ['medical', 'appointments'],
    queryFn: fetchAppointments,
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) =>
      careApi.patch(`/medical/appointments/${id}/cancel`, {
        reason: cancelReason ?? undefined,
        comment: cancelComment.trim() || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medical', 'appointments'] });
      closeCancel();
      toast.success('Appointment cancelled');
    },
    onError: (e: Error) => toast.error(e.message || 'Could not cancel'),
  });

  const rateMutation = useMutation({
    mutationFn: (id: string) =>
      careApi.post(`/medical/appointments/${id}/rate`, {
        rating,
        comment: ratingComment.trim() || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medical', 'appointments'] });
      closeRate();
      toast.success('Thanks for your feedback');
    },
    onError: (e: Error) => toast.error(e.message || 'Could not submit rating'),
  });

  function closeCancel() {
    setCancelTarget(null);
    setCancelReason(null);
    setCancelComment('');
  }
  function closeRate() {
    setRateTarget(null);
    setRating(0);
    setRatingComment('');
  }

  const items = appointments ?? [];
  const filtered = items.filter((a) => {
    if (tab === 'all') return true;
    if (tab === 'upcoming') return isUpcoming(a.status);
    return !isUpcoming(a.status);
  });

  const tabs: { key: Tab; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'upcoming', label: 'Upcoming' },
    { key: 'past', label: 'Past' },
  ];

  return (
    <>
      <CareHeader title="My appointments" back />
      <main className="px-4 pb-28 pt-4">
        {isLoading ? (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="h-32 animate-pulse rounded-2xl border border-gray-100 bg-white shadow-sm"
              />
            ))}
          </div>
        ) : isError ? (
          <EmptyState
            icon={<AlertCircle className="h-5 w-5" />}
            title="Couldn't load appointments"
            description="Something went wrong. Please try again."
            action={
              <Button variant="primary" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<CalendarDays className="h-5 w-5" />}
            title="No appointments yet"
            description="Book an appointment and it will show up here."
            action={
              <Button variant="primary" size="sm" onClick={() => router.push('/care/medical/book')}>
                Book an appointment
              </Button>
            }
          />
        ) : (
          <>
            {/* Tabs */}
            <div className="mb-4 flex gap-1 rounded-xl bg-gray-100 p-1">
              {tabs.map((tb) => (
                <button
                  key={tb.key}
                  type="button"
                  onClick={() => setTab(tb.key)}
                  className={cn(
                    'h-9 flex-1 rounded-lg text-[13px] font-medium transition-colors',
                    tab === tb.key
                      ? 'bg-white text-gray-950 shadow-sm'
                      : 'text-gray-500 hover:text-gray-700',
                  )}
                >
                  {tb.label}
                </button>
              ))}
            </div>

            {filtered.length === 0 ? (
              <div className="py-12 text-center text-[13px] text-gray-500">
                No appointments in this category
              </div>
            ) : (
              <div className="space-y-3">
                {filtered.map((apt) => (
                  <AppointmentCard
                    key={apt.id}
                    apt={apt}
                    onCancel={setCancelTarget}
                    onRate={setRateTarget}
                  />
                ))}
              </div>
            )}
          </>
        )}
      </main>

      {/* Cancel modal */}
      <Modal
        open={!!cancelTarget}
        onClose={closeCancel}
        title="Cancel appointment?"
        description="Please select a reason for cancellation."
        footer={
          <>
            <Button variant="ghost" onClick={closeCancel}>
              Keep it
            </Button>
            <Button
              variant="danger"
              disabled={!cancelReason}
              loading={cancelMutation.isPending}
              onClick={() => cancelTarget && cancelMutation.mutate(cancelTarget.id)}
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
        open={!!rateTarget}
        onClose={closeRate}
        title="Rate your experience"
        description="Your feedback is very valuable to us."
        footer={
          <>
            <Button variant="ghost" onClick={closeRate}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={rating === 0}
              loading={rateMutation.isPending}
              onClick={() => rateTarget && rateMutation.mutate(rateTarget.id)}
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
    </>
  );
}
