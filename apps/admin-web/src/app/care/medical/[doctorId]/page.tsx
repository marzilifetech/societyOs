'use client';

import { useQuery } from '@tanstack/react-query';
import { Stethoscope, Info, CalendarDays, AlertCircle } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';

import { CareHeader } from '@/components/care/chrome';
import { Button, EmptyState } from '@/components/primitives';
import { careApi } from '@/lib/care-api';
import { plural } from '@/lib/display';

import { type DoctorDetail, Stars, doctorSpeciality, doctorQualification } from '../_components';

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

  const speciality = doctorSpeciality(doctor);
  const qualification = doctorQualification(doctor);

  return (
    <>
      <CareHeader title="Doctor profile" back />
      <main className="px-4 pb-32 pt-4">
        {isLoading ? (
          <div className="space-y-3">
            <div className="h-48 animate-pulse rounded-2xl border border-gray-100 bg-white shadow-sm" />
            <div className="h-28 animate-pulse rounded-2xl border border-gray-100 bg-white shadow-sm" />
          </div>
        ) : isError || !doctor ? (
          <EmptyState
            icon={<AlertCircle className="h-5 w-5" />}
            title="Couldn't load doctor"
            description="Something went wrong. Please try again."
            action={
              <Button variant="primary" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        ) : (
          <div className="space-y-4">
            {/* Profile header card */}
            <div className="flex flex-col items-center rounded-2xl border border-gray-100 bg-white p-5 text-center shadow-sm">
              <div className="mb-3 flex h-20 w-20 items-center justify-center overflow-hidden rounded-2xl bg-primary-50 text-primary-700">
                {doctor.photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={doctor.photoUrl} alt="" className="h-full w-full object-cover" />
                ) : (
                  <Stethoscope className="h-9 w-9" />
                )}
              </div>
              <h2 className="text-[18px] font-semibold text-gray-950">Dr. {doctor.name}</h2>
              {speciality && <p className="mt-0.5 text-[14px] text-primary-700">{speciality}</p>}
              {qualification && <p className="mt-0.5 text-[13px] text-gray-500">{qualification}</p>}
              {typeof doctor.avgRating === 'number' && doctor.avgRating > 0 && (
                <div className="mt-3 flex items-center gap-2">
                  <Stars value={doctor.avgRating} />
                  <span className="text-[13px] text-gray-500">
                    {doctor.avgRating.toFixed(1)}
                    {typeof doctor.ratingCount === 'number' &&
                      ` (${plural(doctor.ratingCount, 'review')})`}
                  </span>
                </div>
              )}
            </div>

            {/* Bio */}
            {doctor.bio && (
              <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <div className="mb-2 flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
                    <Info className="h-4 w-4" />
                  </span>
                  <h3 className="text-[14px] font-semibold text-gray-950">About</h3>
                </div>
                <p className="text-[14px] leading-relaxed text-gray-600">{doctor.bio}</p>
              </div>
            )}

            {/* Available days */}
            {doctor.availableDays?.length ? (
              <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
                <div className="mb-3 flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                    <CalendarDays className="h-4 w-4" />
                  </span>
                  <h3 className="text-[14px] font-semibold text-gray-950">Available days</h3>
                </div>
                <div className="flex flex-wrap gap-2">
                  {doctor.availableDays.map((d) => (
                    <span
                      key={d}
                      className="rounded-full bg-primary-50 px-3 py-1.5 text-[13px] font-medium text-primary-700"
                    >
                      {d}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Reviews */}
            {doctor.reviews?.length ? (
              <div>
                <h3 className="mb-3 text-[15px] font-semibold text-gray-950">Patient reviews</h3>
                <div className="space-y-3">
                  {doctor.reviews.map((r) => (
                    <div
                      key={r.id}
                      className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm"
                    >
                      <div className="mb-1.5 flex items-center justify-between">
                        <p className="text-[14px] font-semibold text-gray-950">
                          {r.residentName ?? 'Resident'}
                        </p>
                        <Stars value={r.rating} />
                      </div>
                      {r.comment && (
                        <p className="text-[13px] leading-relaxed text-gray-600">{r.comment}</p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </main>

      {/* Sticky footer CTA */}
      {doctor && (
        <div className="sticky bottom-0 z-10 border-t border-gray-100 bg-white/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur">
          <Button
            variant="primary"
            fullWidth
            className="h-12 rounded-xl"
            leadingIcon={<CalendarDays className="h-4 w-4" />}
            onClick={() => router.push(`/care/medical/book?doctorId=${doctor.id}`)}
          >
            Book appointment
          </Button>
        </div>
      )}
    </>
  );
}
