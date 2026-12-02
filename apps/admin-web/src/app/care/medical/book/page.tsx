'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Stethoscope, Check, CalendarDays } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { CareHeader } from '@/components/care/chrome';
import { Button, Field, Textarea, cn } from '@/components/primitives';
import { careApi } from '@/lib/care-api';

import {
  type Doctor,
  type Slot,
  getDateOptions,
  filterPastTimeSlots,
  doctorSpeciality,
} from '../_components';

function BookInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();

  const paramDoctorId = searchParams.get('doctorId') ?? '';
  const dateOptions = useMemo(() => getDateOptions(), []);

  const [selectedDoctorId, setSelectedDoctorId] = useState(paramDoctorId);
  const [selectedDate, setSelectedDate] = useState(dateOptions[0].value);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
  const [notes, setNotes] = useState('');

  // Doctors — always fetched so we can show the name; picker only shown when
  // no doctor was passed in the URL.
  const { data: doctors } = useQuery<Doctor[]>({
    queryKey: ['medical', 'doctors'],
    queryFn: () => careApi.get<Doctor[]>('/medical/doctors'),
  });

  const { data: slots, isLoading: loadingSlots } = useQuery<Slot[]>({
    queryKey: ['medical', 'slots', selectedDoctorId, selectedDate],
    queryFn: () =>
      careApi.get<Slot[]>(`/medical/slots?doctorId=${selectedDoctorId}&date=${selectedDate}`),
    enabled: !!selectedDoctorId,
  });

  const bookMutation = useMutation({
    mutationFn: () =>
      careApi.post<{ id?: string }>('/medical/appointments', {
        doctorId: selectedDoctorId,
        date: selectedDate,
        timeSlot: selectedSlot,
        notes: notes.trim() || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medical', 'slots'] });
      qc.invalidateQueries({ queryKey: ['medical', 'appointments'] });
      toast.success('Appointment booked');
      router.push('/care/medical/appointments');
    },
    onError: (e: Error) => toast.error(e.message || 'Could not book appointment'),
  });

  const visibleSlots = slots ? filterPastTimeSlots(slots, selectedDate) : [];
  const canConfirm = !!selectedDoctorId && !!selectedSlot;

  return (
    <>
      <CareHeader title="Book appointment" back />
      <main className="px-4 pb-32 pt-4">
        {/* Doctor picker (only when none passed) */}
        {!paramDoctorId && (
          <section className="mb-6">
            <h2 className="mb-3 text-[14px] font-semibold text-gray-950">Select doctor</h2>
            {doctors?.length ? (
              <div className="space-y-2.5">
                {doctors.map((doc) => {
                  const selected = selectedDoctorId === doc.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => {
                        setSelectedDoctorId(doc.id);
                        setSelectedSlot(null);
                      }}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition-colors',
                        selected
                          ? 'border-primary-500 bg-white ring-1 ring-primary-500'
                          : 'border-transparent bg-gray-50 hover:bg-gray-100',
                      )}
                    >
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
                        <Stethoscope className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-semibold text-gray-950">
                          Dr. {doc.name}
                        </p>
                        {doctorSpeciality(doc) && (
                          <p className="truncate text-[12px] text-gray-500">
                            {doctorSpeciality(doc)}
                          </p>
                        )}
                      </div>
                      {selected && (
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary-500 text-white">
                          <Check className="h-4 w-4" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[13px] text-gray-500">Loading doctors…</p>
            )}
          </section>
        )}

        {/* Date strip */}
        <section className="mb-6">
          <h2 className="mb-3 text-[14px] font-semibold text-gray-950">Choose a date</h2>
          <div className="-mx-4 flex gap-2.5 overflow-x-auto px-4 pb-1">
            {dateOptions.map((opt) => {
              const selected = selectedDate === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setSelectedDate(opt.value);
                    setSelectedSlot(null);
                  }}
                  className={cn(
                    'flex h-[72px] w-16 shrink-0 flex-col items-center justify-center rounded-2xl border transition-colors',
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
                      'mt-0.5 text-[18px] font-semibold',
                      selected ? 'text-primary-700' : 'text-gray-950',
                    )}
                  >
                    {opt.day}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Slots */}
        <section className="mb-6">
          <h2 className="mb-3 text-[14px] font-semibold text-gray-950">Available slots</h2>
          {!selectedDoctorId ? (
            <div className="rounded-2xl border border-gray-100 bg-gray-50 p-5 text-center text-[13px] text-gray-500">
              Select a doctor to view available slots
            </div>
          ) : loadingSlots ? (
            <div className="flex flex-wrap gap-2.5">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-11 w-28 animate-pulse rounded-xl bg-gray-100" />
              ))}
            </div>
          ) : !visibleSlots.length ? (
            <div className="rounded-2xl border border-gray-100 bg-gray-50 p-5 text-center text-[13px] text-gray-500">
              No slots available for this date
            </div>
          ) : (
            <div className="flex flex-wrap gap-2.5">
              {visibleSlots.map((slot) => {
                const selected = selectedSlot === slot.timeSlot;
                return (
                  <button
                    key={slot.timeSlot}
                    type="button"
                    disabled={!slot.available}
                    onClick={() => slot.available && setSelectedSlot(slot.timeSlot)}
                    className={cn(
                      'h-11 min-w-[7rem] rounded-xl border px-4 text-[13px] font-medium transition-colors',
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
        </section>

        {/* Notes */}
        <section>
          <Field label="Notes for doctor" hint="Optional — symptoms or context to share">
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any symptoms or context to share…"
              maxLength={2000}
              rows={4}
            />
          </Field>
        </section>
      </main>

      {/* Sticky confirm footer */}
      <div className="sticky bottom-0 z-10 border-t border-gray-100 bg-white/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur">
        <Button
          variant="primary"
          fullWidth
          className="h-12 rounded-xl"
          disabled={!canConfirm}
          loading={bookMutation.isPending}
          leadingIcon={<CalendarDays className="h-4 w-4" />}
          onClick={() => bookMutation.mutate()}
        >
          Confirm booking
        </Button>
      </div>
    </>
  );
}

export default function BookAppointmentPage() {
  return (
    <Suspense
      fallback={
        <>
          <CareHeader title="Book appointment" back />
          <main className="px-4 pt-4">
            <p className="text-[13px] text-gray-500">Loading…</p>
          </main>
        </>
      }
    >
      <BookInner />
    </Suspense>
  );
}
