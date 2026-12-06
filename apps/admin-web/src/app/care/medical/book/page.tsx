'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarCheck, Check } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useMemo, useState } from 'react';

import { Button, Heading, Skeleton, Text, TextField, cn, showToast } from '@marzi/ui-web';

import { CareFooter, CareHeader } from '@/components/care/chrome';
import { careApi } from '@/lib/care-api';
import {
  dateOptions,
  doctorSpeciality,
  removePastSlots,
  type Doctor,
  type Slot,
} from '@/lib/care-medical';

import { DayStrip, DoctorAvatar, SlotGrid } from '../_components';

/** One doctor to choose, as a radio card with a tick. */
function DoctorPicker({
  doctors,
  value,
  onChange,
}: {
  doctors: Doctor[] | undefined;
  value: string;
  onChange: (id: string) => void;
}) {
  if (!doctors) {
    return (
      <div className="flex flex-col gap-2">
        {[0, 1].map((i) => (
          <Skeleton key={i} height={80} radius={16} />
        ))}
      </div>
    );
  }
  if (doctors.length === 0) {
    return (
      <Text variant="body" tone="muted">
        No doctors are listed for your society yet.
      </Text>
    );
  }
  return (
    <div role="radiogroup" aria-label="Doctor" className="flex flex-col gap-2">
      {doctors.map((doc) => {
        const selected = value === doc.id;
        return (
          <button
            key={doc.id}
            type="button"
            role="radio"
            aria-checked={selected}
            onClick={() => onChange(doc.id)}
            className={cn(
              'flex w-full items-center gap-3 rounded-card border bg-card p-3 text-left transition-colors duration-fast',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
              selected ? 'border-primary ring-1 ring-primary' : 'border-card-border hover:bg-muted',
            )}
          >
            <DoctorAvatar photoUrl={doc.photoUrl} />
            <span className="flex min-w-0 flex-1 flex-col">
              <Text as="span" variant="bodyStrong">
                Dr. {doc.name}
              </Text>
              {doctorSpeciality(doc) && (
                <Text as="span" variant="caption" tone="muted">
                  {doctorSpeciality(doc)}
                </Text>
              )}
            </span>
            {selected && (
              <span
                aria-hidden="true"
                className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground [&_svg]:size-4"
              >
                <Check />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function Step({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <Heading level={2} className="text-headline">
        {title}
      </Heading>
      {children}
    </section>
  );
}

function BookInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const qc = useQueryClient();

  const paramDoctorId = searchParams.get('doctorId') ?? '';
  const days = useMemo(() => dateOptions(new Date()), []);

  const [doctorId, setDoctorId] = useState(paramDoctorId);
  const [date, setDate] = useState(days[0].value);
  const [slot, setSlot] = useState<string | null>(null);
  const [notes, setNotes] = useState('');

  // Fetched even with a doctor in the URL, to show who the visit is with.
  const { data: doctors } = useQuery<Doctor[]>({
    queryKey: ['medical', 'doctors'],
    queryFn: () => careApi.get<Doctor[]>('/medical/doctors'),
  });
  const chosen = doctors?.find((d) => d.id === doctorId);

  const { data: slots, isLoading: loadingSlots } = useQuery<Slot[]>({
    queryKey: ['medical', 'slots', doctorId, date],
    queryFn: () => careApi.get<Slot[]>(`/medical/slots?doctorId=${doctorId}&date=${date}`),
    enabled: !!doctorId,
  });

  const book = useMutation({
    mutationFn: () =>
      careApi.post<{ id?: string }>('/medical/appointments', {
        doctorId,
        date,
        timeSlot: slot,
        notes: notes.trim() || undefined,
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medical', 'slots'] });
      qc.invalidateQueries({ queryKey: ['medical', 'appointments'] });
      showToast({ message: 'Appointment booked', tone: 'success' });
      router.push('/care/medical/appointments');
    },
    onError: (e: Error) =>
      showToast({ message: e.message || 'We couldn’t book that. Try again.', tone: 'danger' }),
  });

  const open = slots ? removePastSlots(slots, date, new Date()) : [];

  return (
    <>
      <CareHeader title="Book appointment" back />
      <main className="flex flex-col gap-6 px-4 pb-8 pt-4">
        {paramDoctorId ? (
          chosen && (
            <div className="flex items-center gap-3">
              <DoctorAvatar photoUrl={chosen.photoUrl} />
              <div className="flex min-w-0 flex-col">
                <Text variant="bodyStrong">Dr. {chosen.name}</Text>
                {doctorSpeciality(chosen) && (
                  <Text variant="caption" tone="muted">
                    {doctorSpeciality(chosen)}
                  </Text>
                )}
              </div>
            </div>
          )
        ) : (
          <Step title="Choose a doctor">
            <DoctorPicker
              doctors={doctors}
              value={doctorId}
              onChange={(id) => {
                setDoctorId(id);
                setSlot(null);
              }}
            />
          </Step>
        )}

        <Step title="Choose a day">
          <DayStrip
            options={days}
            value={date}
            onChange={(d) => {
              setDate(d);
              setSlot(null);
            }}
          />
        </Step>

        <Step title="Choose a time">
          {doctorId ? (
            <SlotGrid slots={open} loading={loadingSlots} value={slot} onChange={setSlot} />
          ) : (
            <Text variant="body" tone="muted" className="rounded-card bg-muted p-4 text-center">
              Choose a doctor to see their open times.
            </Text>
          )}
        </Step>

        <TextField
          id="care-book-notes"
          label="Notes for the doctor (optional)"
          hint="Symptoms, or anything they should know before the visit."
          value={notes}
          onChangeText={setNotes}
          maxLength={2000}
          rows={4}
          multiline
        />
      </main>

      <CareFooter>
        <Button
          size="lg"
          fullWidth
          icon={<CalendarCheck />}
          disabled={!doctorId || !slot}
          loading={book.isPending}
          onPress={() => book.mutate()}
        >
          Confirm booking
        </Button>
      </CareFooter>
    </>
  );
}

export default function BookAppointmentPage() {
  return (
    <Suspense
      fallback={
        <>
          <CareHeader title="Book appointment" back />
          <main className="flex flex-col gap-3 px-4 pt-4">
            <Skeleton height={80} radius={16} />
            <Skeleton height={80} radius={16} />
          </main>
        </>
      }
    >
      <BookInner />
    </Suspense>
  );
}
