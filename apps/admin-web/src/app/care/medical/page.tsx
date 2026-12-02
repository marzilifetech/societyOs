'use client';

import { useQuery } from '@tanstack/react-query';
import {
  Stethoscope,
  Star,
  Clock,
  CalendarDays,
  CalendarPlus,
  Phone,
  AlertCircle,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';

import { CareHeader, CareBody, BottomNav } from '@/components/care/chrome';
import { Button, EmptyState, cn } from '@/components/primitives';
import { careApi } from '@/lib/care-api';

import {
  type Doctor,
  type EmergencyContact,
  doctorSpeciality,
  doctorQualification,
} from './_components';

function DoctorCard({ doctor }: { doctor: Doctor }) {
  const router = useRouter();
  const speciality = doctorSpeciality(doctor);
  const qualification = doctorQualification(doctor);
  const available = doctor.isAvailable !== false;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => router.push(`/care/medical/${doctor.id}`)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          router.push(`/care/medical/${doctor.id}`);
        }
      }}
      className="w-full cursor-pointer rounded-2xl border border-gray-100 bg-white p-4 text-left shadow-sm transition-colors active:bg-gray-50"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary-50 text-primary-700">
          {doctor.photoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={doctor.photoUrl} alt="" className="h-full w-full object-cover" />
          ) : (
            <Stethoscope className="h-7 w-7" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="truncate text-[15px] font-semibold text-gray-950">Dr. {doctor.name}</p>
            {typeof doctor.rating === 'number' && (
              <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-semibold text-amber-700">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                {doctor.rating.toFixed(1)}
              </span>
            )}
          </div>
          {speciality && (
            <p className="mt-0.5 truncate text-[13px] text-primary-700">{speciality}</p>
          )}
          {qualification && (
            <p className="mt-0.5 truncate text-[12px] text-gray-500">{qualification}</p>
          )}
          <div className="mt-1.5 flex items-center gap-3">
            <span
              className={cn(
                'inline-flex items-center gap-1 text-[12px] font-medium',
                available ? 'text-emerald-600' : 'text-gray-400',
              )}
            >
              <span
                className={cn(
                  'h-1.5 w-1.5 rounded-full',
                  available ? 'bg-emerald-500' : 'bg-gray-300',
                )}
              />
              {available ? 'Available' : 'Unavailable'}
            </span>
            {doctor.nextSlot && (
              <span className="inline-flex items-center gap-1 text-[12px] text-gray-500">
                <Clock className="h-3.5 w-3.5" />
                Next: {doctor.nextSlot}
              </span>
            )}
          </div>
        </div>
      </div>
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          router.push(`/care/medical/book?doctorId=${doctor.id}`);
        }}
        className="mt-3 h-11 w-full rounded-xl bg-gray-950 text-[13px] font-semibold text-white transition-colors hover:bg-gray-800 active:bg-black"
      >
        Book appointment
      </button>
    </div>
  );
}

export default function MedicalHome() {
  const {
    data: doctors,
    isLoading,
    isError,
    refetch,
  } = useQuery<Doctor[]>({
    queryKey: ['medical', 'doctors'],
    queryFn: () => careApi.get<Doctor[]>('/medical/doctors'),
  });

  const { data: contacts } = useQuery<EmergencyContact[]>({
    queryKey: ['medical', 'emergency-contacts'],
    queryFn: () => careApi.get<EmergencyContact[]>('/medical/emergency-contacts'),
  });

  return (
    <>
      <CareHeader title="Med Help Desk" subtitle="Book a doctor & manage visits" />
      <CareBody>
        {/* Quick actions */}
        <div className="mb-5 grid grid-cols-2 gap-3">
          <Link
            href="/care/medical/book"
            className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm transition-colors active:bg-gray-50"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
              <CalendarPlus className="h-5 w-5" />
            </div>
            <p className="mt-3 text-[14px] font-semibold text-gray-950">Book appointment</p>
            <p className="mt-0.5 text-[12px] text-gray-500">Schedule a visit</p>
          </Link>
          <Link
            href="/care/medical/appointments"
            className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm transition-colors active:bg-gray-50"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <CalendarDays className="h-5 w-5" />
            </div>
            <p className="mt-3 text-[14px] font-semibold text-gray-950">My appointments</p>
            <p className="mt-0.5 text-[12px] text-gray-500">Upcoming & past</p>
          </Link>
        </div>

        {/* Doctors */}
        <h2 className="mb-3 text-[15px] font-semibold text-gray-950">Available doctors</h2>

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
            title="Couldn't load doctors"
            description="Something went wrong. Please try again."
            action={
              <Button variant="primary" size="sm" onClick={() => refetch()}>
                Retry
              </Button>
            }
          />
        ) : !doctors?.length ? (
          <EmptyState
            icon={<Stethoscope className="h-5 w-5" />}
            title="No doctors available"
            description="There are no doctors listed for your society yet."
          />
        ) : (
          <div className="space-y-3">
            {doctors.map((doc) => (
              <DoctorCard key={doc.id} doctor={doc} />
            ))}
          </div>
        )}

        {/* Emergency contacts */}
        {contacts?.length ? (
          <div className="mt-6">
            <h2 className="mb-3 text-[15px] font-semibold text-gray-950">Emergency contacts</h2>
            <div className="divide-y divide-primary-100 rounded-2xl border border-primary-100 bg-primary-50">
              {contacts.map((c) => (
                <a
                  key={c.id}
                  href={`tel:${c.phone}`}
                  className="flex items-center gap-3 p-4 transition-colors first:rounded-t-2xl last:rounded-b-2xl active:bg-primary-100/60"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary-500 text-white">
                    <Phone className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-semibold text-gray-950">{c.name}</p>
                    {c.role && <p className="truncate text-[12px] text-gray-500">{c.role}</p>}
                  </div>
                  <span className="shrink-0 text-[14px] font-semibold text-primary-700">
                    {c.phone}
                  </span>
                </a>
              ))}
            </div>
          </div>
        ) : null}
      </CareBody>

      <BottomNav />
    </>
  );
}
