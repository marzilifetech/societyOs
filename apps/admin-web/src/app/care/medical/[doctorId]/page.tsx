'use client';

import { useQuery } from '@tanstack/react-query';
import { CalendarDays } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';

import { Badge, Button, Card, ErrorState, Heading, Skeleton, Text } from '@marzi/ui-web';

import { CareFooter, CareHeader } from '@/components/care/chrome';
import { careApi } from '@/lib/care-api';
import { doctorQualification, doctorSpeciality, type DoctorDetail } from '@/lib/care-medical';
import { plural } from '@/lib/display';

import { DoctorAvatar, Stars } from '../_components';

function Profile({ doctor }: { doctor: DoctorDetail }) {
  const speciality = doctorSpeciality(doctor);
  const qualification = doctorQualification(doctor);
  const rated = typeof doctor.avgRating === 'number' && doctor.avgRating > 0;

  return (
    <div className="flex flex-col gap-4">
      <Card padding="lg" className="flex flex-col items-center gap-1 text-center">
        <div className="mb-2">
          <DoctorAvatar photoUrl={doctor.photoUrl} size="lg" />
        </div>
        <Heading level={2} className="text-title-3">
          Dr. {doctor.name}
        </Heading>
        {speciality && (
          <Text variant="body" className="text-primary-ink">
            {speciality}
          </Text>
        )}
        {qualification && (
          <Text variant="caption" tone="muted">
            {qualification}
          </Text>
        )}
        {rated && (
          <div className="mt-2 flex items-center gap-2">
            <Stars value={doctor.avgRating!} />
            <Text as="span" variant="caption" tone="muted">
              {doctor.avgRating!.toFixed(1)}
              {typeof doctor.ratingCount === 'number' &&
                ` (${plural(doctor.ratingCount, 'review')})`}
            </Text>
          </div>
        )}
      </Card>

      {doctor.bio && (
        <Card padding="lg" className="flex flex-col gap-2">
          <Heading level={3} className="text-headline">
            About
          </Heading>
          <Text variant="body">{doctor.bio}</Text>
        </Card>
      )}

      {doctor.availableDays?.length ? (
        <Card padding="lg" className="flex flex-col gap-3">
          <Heading level={3} className="text-headline">
            Days available
          </Heading>
          <ul className="flex flex-wrap gap-2">
            {doctor.availableDays.map((d) => (
              <li key={d}>
                <Badge tone="primary">{d}</Badge>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      {doctor.reviews?.length ? (
        <section className="flex flex-col gap-3" aria-labelledby="care-reviews">
          <Heading level={3} id="care-reviews" className="text-headline">
            What residents say
          </Heading>
          <ul className="flex flex-col gap-3">
            {doctor.reviews.map((r) => (
              <li key={r.id}>
                <Card className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <Text as="span" variant="bodyStrong">
                      {r.residentName ?? 'A resident'}
                    </Text>
                    <Stars value={r.rating} />
                  </div>
                  {r.comment && <Text variant="body">{r.comment}</Text>}
                </Card>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

export default function DoctorProfile() {
  const params = useParams<{ doctorId: string }>();
  const router = useRouter();
  const doctorId = params?.doctorId;

  const {
    data: doctor,
    isLoading,
    isError,
    refetch,
  } = useQuery<DoctorDetail>({
    queryKey: ['medical', 'doctor', doctorId],
    queryFn: () => careApi.get<DoctorDetail>(`/medical/doctors/${doctorId}`),
    enabled: !!doctorId,
  });

  let body: React.ReactNode;
  if (isLoading) {
    body = (
      <div className="flex flex-col gap-3">
        <Skeleton height={224} radius={16} />
        <Skeleton height={112} radius={16} />
      </div>
    );
  } else if (isError || !doctor) {
    body = (
      <ErrorState
        title="We couldn’t load this doctor"
        body="Check your connection and try again."
        onRetry={() => void refetch()}
      />
    );
  } else {
    body = <Profile doctor={doctor} />;
  }

  return (
    <>
      <CareHeader title="Doctor" back />
      <main className="px-4 pb-8 pt-4">{body}</main>
      {doctor && (
        <CareFooter>
          <Button
            size="lg"
            fullWidth
            icon={<CalendarDays />}
            onPress={() => router.push(`/care/medical/book?doctorId=${doctor.id}`)}
          >
            Book appointment
          </Button>
        </CareFooter>
      )}
    </>
  );
}
