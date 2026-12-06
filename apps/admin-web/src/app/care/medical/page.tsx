'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarDays, CalendarPlus, Clock, Phone, Star, Stethoscope } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { Button, Card, EmptyState, ErrorState, Heading, Skeleton, Text, cn } from '@marzi/ui-web';

import { BottomNav, CareBody, CareHeader, CareTile } from '@/components/care/chrome';
import { careApi } from '@/lib/care-api';
import {
  doctorQualification,
  doctorSpeciality,
  type Doctor,
  type EmergencyContact,
} from '@/lib/care-medical';

import { DoctorAvatar } from './_components';

/**
 * The doctor's details open the profile; booking is its own button beside
 * them, so neither control sits inside the other.
 */
function DoctorCard({ doctor }: { doctor: Doctor }) {
  const router = useRouter();
  const speciality = doctorSpeciality(doctor);
  const qualification = doctorQualification(doctor);
  const available = doctor.isAvailable !== false;

  return (
    <Card className="flex flex-col gap-3">
      <Link
        href={`/care/medical/${doctor.id}`}
        className="-m-2 flex items-start gap-3 rounded-control p-2 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <DoctorAvatar photoUrl={doctor.photoUrl} />
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="flex items-start justify-between gap-2">
            <Text as="span" variant="bodyStrong">
              Dr. {doctor.name}
            </Text>
            {typeof doctor.rating === 'number' && (
              <Text
                as="span"
                variant="label"
                className="inline-flex shrink-0 items-center gap-1 text-tone-warning-ink"
              >
                <Star aria-hidden="true" className="size-4 fill-warning text-warning" />
                {doctor.rating.toFixed(1)}
                <span className="sr-only"> out of 5</span>
              </Text>
            )}
          </span>
          {speciality && (
            <Text as="span" variant="body" className="text-primary-ink">
              {speciality}
            </Text>
          )}
          {qualification && (
            <Text as="span" variant="caption" tone="muted">
              {qualification}
            </Text>
          )}
          <span className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1">
            <Text
              as="span"
              variant="caption"
              className={cn(
                'inline-flex items-center gap-1.5',
                available ? 'text-tone-success-ink' : 'text-muted-foreground',
              )}
            >
              <span
                aria-hidden="true"
                className={cn(
                  'size-2 rounded-full',
                  available ? 'bg-success' : 'bg-muted-foreground',
                )}
              />
              {available ? 'Available' : 'Not available'}
            </Text>
            {doctor.nextSlot && (
              <Text
                as="span"
                variant="caption"
                tone="muted"
                className="inline-flex items-center gap-1"
              >
                <Clock aria-hidden="true" className="size-4" />
                Next: {doctor.nextSlot}
              </Text>
            )}
          </span>
        </span>
      </Link>
      <Button
        fullWidth
        icon={<CalendarPlus />}
        accessibilityLabel={`Book an appointment with Dr. ${doctor.name}`}
        onPress={() => router.push(`/care/medical/book?doctorId=${doctor.id}`)}
      >
        Book appointment
      </Button>
    </Card>
  );
}

function DoctorList() {
  const {
    data: doctors,
    isLoading,
    isError,
    refetch,
  } = useQuery<Doctor[]>({
    queryKey: ['medical', 'doctors'],
    queryFn: () => careApi.get<Doctor[]>('/medical/doctors'),
  });

  if (isLoading) {
    return (
      <div className="flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} height={168} radius={16} />
        ))}
      </div>
    );
  }
  if (isError) {
    return (
      <ErrorState
        title="We couldn’t load the doctors"
        body="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    );
  }
  if (!doctors?.length) {
    return (
      <EmptyState
        icon={<Stethoscope />}
        title="No doctors listed yet"
        body="Your society hasn’t added any doctors. Ask the office if you need one."
      />
    );
  }
  return (
    <ul className="flex flex-col gap-3">
      {doctors.map((doc) => (
        <li key={doc.id}>
          <DoctorCard doctor={doc} />
        </li>
      ))}
    </ul>
  );
}

export default function MedicalHome() {
  const { data: contacts } = useQuery<EmergencyContact[]>({
    queryKey: ['medical', 'emergency-contacts'],
    queryFn: () => careApi.get<EmergencyContact[]>('/medical/emergency-contacts'),
  });

  return (
    <>
      <CareHeader title="Medical" subtitle="Book a doctor and manage your visits" />
      <CareBody className="flex flex-col gap-6">
        <ul className="grid grid-cols-2 gap-3">
          <li>
            <CareTile
              href="/care/medical/book"
              title="Book appointment"
              desc="Choose a doctor and a time"
              icon={CalendarPlus}
              tint="bg-band text-primary-ink"
            />
          </li>
          <li>
            <CareTile
              href="/care/medical/appointments"
              title="My appointments"
              desc="Upcoming and past visits"
              icon={CalendarDays}
              tint="bg-tone-info text-tone-info-ink"
            />
          </li>
        </ul>

        <section className="flex flex-col gap-3" aria-labelledby="care-doctors">
          <Heading level={2} id="care-doctors" className="text-headline">
            Doctors
          </Heading>
          <DoctorList />
        </section>

        {contacts?.length ? (
          <section className="flex flex-col gap-3" aria-labelledby="care-emergency">
            <Heading level={2} id="care-emergency" className="text-headline">
              Emergency contacts
            </Heading>
            <Card padding="none" className="divide-y divide-border overflow-hidden">
              {contacts.map((c) => (
                <a
                  key={c.id}
                  href={`tel:${c.phone}`}
                  aria-label={`Call ${c.name}, ${c.phone}`}
                  className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                >
                  <span
                    aria-hidden="true"
                    className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground [&_svg]:size-5"
                  >
                    <Phone />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <Text as="span" variant="bodyStrong">
                      {c.name}
                    </Text>
                    {c.role && (
                      <Text as="span" variant="caption" tone="muted">
                        {c.role}
                      </Text>
                    )}
                  </span>
                  <Text as="span" variant="label" className="shrink-0 text-primary-ink">
                    {c.phone}
                  </Text>
                </a>
              ))}
            </Card>
          </section>
        ) : null}
      </CareBody>

      <BottomNav />
    </>
  );
}
