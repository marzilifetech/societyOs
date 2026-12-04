'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Calendar, MessageSquare, ArrowLeft, Star } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { dayLabel, humanizeEnum, plural } from '@/lib/display';

interface Doctor {
  id: string;
  name: string;
  designation: string;
  specialty?: string;
  qualifications?: string;
  availableDays?: string[];
}

interface DoctorAppointment {
  id: string;
  residentName: string;
  flat: string;
  date: string;
  slot: string;
  status: string;
}

/** As GET /medical/admin/medical/staff/:id/ratings returns it. */
interface DoctorRatings {
  avg: number;
  count: number;
  recent: Array<{
    rating: number;
    comment: string | null;
    residentName: string;
    createdAt: string;
  }>;
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function DoctorDetailPage() {
  const { id } = useParams<{ id: string }>();
  const qc = useQueryClient();
  const [activeTab, setActiveTab] = useState<'schedule' | 'appointments' | 'ratings'>('schedule');
  const [availableDays, setAvailableDays] = useState<string[]>([]);
  const [daysEditing, setDaysEditing] = useState(false);

  const {
    data: doctor,
    isLoading,
    isError,
    refetch,
    error,
  } = useQuery<Doctor>({
    queryKey: ['doctor', id],
    queryFn: () => api.get<Doctor>(`/medical/doctors/${id}`),
  });

  useEffect(() => {
    if (doctor && !daysEditing) {
      setAvailableDays(doctor.availableDays ?? []);
    }
  }, [doctor, daysEditing]);

  const { data: appointments } = useQuery<DoctorAppointment[]>({
    queryKey: ['doctor-appointments', id],
    queryFn: () =>
      api.get<DoctorAppointment[]>(`/medical/admin/medical/appointments?doctorId=${id}`),
    enabled: activeTab === 'appointments',
  });

  const {
    data: ratings,
    isLoading: ratingsLoading,
    isError: ratingsFailed,
    refetch: refetchRatings,
  } = useQuery<DoctorRatings>({
    queryKey: ['doctor-ratings', id],
    queryFn: () => api.get<DoctorRatings>(`/medical/admin/medical/staff/${id}/ratings`),
    enabled: activeTab === 'ratings',
  });

  const schedMutation = useMutation({
    mutationFn: () => api.patch(`/medical/admin/medical/staff/${id}`, { availableDays }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['doctor', id] });
      setDaysEditing(false);
      toast.success('Schedule updated');
    },
    onError: (err: Error) => toast.error(err.message ?? 'Save failed'),
  });

  function toggleDay(day: string) {
    setAvailableDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  }

  if (isLoading) return <div className="p-6 text-gray-400 lg:p-8">Loading…</div>;
  if (isError) {
    const notFound = /not found/i.test(error?.message ?? '');
    return (
      <div className="p-6 lg:p-8">
        <Link
          href="/medical/doctors"
          className="mb-4 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Doctors
        </Link>
        {notFound ? (
          <div className="rounded-2xl border border-gray-100 bg-white py-16 text-center">
            <p className="font-medium text-gray-700">Doctor not found</p>
            <p className="mt-1 text-sm text-gray-400">This doctor may have been removed.</p>
          </div>
        ) : (
          <ErrorState
            onRetry={refetch}
            message="Doctor information couldn't be loaded. Your data is safe — please try again."
          />
        )}
      </div>
    );
  }
  if (!doctor) return <div className="p-6 text-gray-400 lg:p-8">Doctor not found</div>;

  const TABS = [
    { key: 'schedule' as const, label: 'Schedule' },
    { key: 'appointments' as const, label: 'Appointments' },
    { key: 'ratings' as const, label: 'Ratings' },
  ];

  return (
    <div className="p-6 lg:p-8">
      <Link
        href="/medical/doctors"
        className="mb-4 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Doctors
      </Link>
      <div className="mb-6">
        <div className="mb-4 flex items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary-100">
            <span className="text-xl font-bold text-primary-600">
              {doctor.name
                ?.split(' ')
                .map((n: string) => n[0])
                .join('')
                .slice(0, 2)
                .toUpperCase()}
            </span>
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{doctor.name}</h1>
            <p className="text-sm text-gray-500">
              {doctor.designation}
              {doctor.specialty ? ` · ${doctor.specialty}` : ''}
            </p>
            {doctor.qualifications && (
              <p className="mt-0.5 text-xs text-gray-400">{doctor.qualifications}</p>
            )}
          </div>
        </div>
      </div>

      <div className="mb-6 flex gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={cn(
              'rounded-xl px-4 py-2 text-sm font-medium transition-colors',
              activeTab === tab.key
                ? 'bg-primary-500 text-white'
                : 'border border-gray-200 bg-white text-gray-600 hover:bg-gray-50',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === 'schedule' && (
        <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-semibold text-gray-900">Available Days</h2>
            {!daysEditing ? (
              <button
                onClick={() => {
                  setDaysEditing(true);
                  setAvailableDays(doctor.availableDays ?? []);
                }}
                className="text-sm text-primary-500 hover:underline"
              >
                Edit
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  onClick={() => schedMutation.mutate()}
                  disabled={schedMutation.isPending}
                  className="rounded-lg bg-primary-500 px-3 py-1 text-sm text-white disabled:opacity-40"
                >
                  {schedMutation.isPending ? 'Saving…' : 'Save'}
                </button>
                <button
                  onClick={() => setDaysEditing(false)}
                  className="text-sm text-gray-500 hover:text-gray-700"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {DAYS.map((day) => {
              const active = (daysEditing ? availableDays : (doctor.availableDays ?? [])).includes(
                day,
              );
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => daysEditing && toggleDay(day)}
                  className={cn(
                    'rounded-xl border px-4 py-2 text-sm font-medium transition-colors',
                    active
                      ? 'border-primary-500 bg-primary-500 text-white'
                      : 'border-gray-200 text-gray-500',
                    !daysEditing && 'cursor-default',
                  )}
                >
                  {day}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {activeTab === 'appointments' && (
        <div className="overflow-x-auto rounded-2xl border border-gray-100 bg-white shadow-sm">
          {!appointments?.length ? (
            <div className="py-16 text-center">
              <Calendar className="mx-auto mb-3 h-10 w-10 text-gray-300" />
              <p className="font-medium text-gray-700">No appointments yet</p>
              <p className="mt-1 text-sm text-gray-400">
                This doctor&apos;s bookings will appear here.
              </p>
            </div>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100">
                  {['Resident', 'Flat', 'Date', 'Slot', 'Status'].map((h) => (
                    <th
                      key={h}
                      className="px-5 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {appointments.map((appt) => (
                  <tr key={appt.id} className="hover:bg-gray-50">
                    <td className="px-5 py-3 font-medium text-gray-900">{appt.residentName}</td>
                    <td className="px-5 py-3 text-gray-600">{appt.flat}</td>
                    <td className="px-5 py-3 text-gray-600">
                      {new Date(appt.date).toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </td>
                    <td className="px-5 py-3 text-gray-600">{appt.slot}</td>
                    <td className="px-5 py-3">
                      <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs text-blue-700">
                        {humanizeEnum(appt.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {activeTab === 'ratings' && (
        <RatingsPanel
          ratings={ratings}
          loading={ratingsLoading}
          failed={ratingsFailed}
          onRetry={() => refetchRatings()}
        />
      )}
    </div>
  );
}

/** The Ratings tab: residents' scores and comments for this doctor. */
function RatingsPanel({
  ratings,
  loading,
  failed,
  onRetry,
}: {
  ratings: DoctorRatings | undefined;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
}) {
  if (failed) {
    return <ErrorState message="Reviews didn't load. Please try again." onRetry={onRetry} />;
  }
  if (loading) {
    return (
      <div className="rounded-2xl border border-gray-100 bg-white py-16 text-center text-sm text-gray-400">
        Loading reviews…
      </div>
    );
  }
  if (!ratings?.count) {
    return (
      <div className="rounded-2xl border border-gray-100 bg-white py-16 text-center">
        <MessageSquare className="mx-auto mb-3 h-10 w-10 text-gray-300" />
        <p className="font-medium text-gray-700">No reviews yet</p>
        <p className="mt-1 text-sm text-gray-400">Resident feedback will appear once collected.</p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <Star className="h-8 w-8 fill-amber-400 text-amber-400" aria-hidden />
        <div>
          <p className="text-2xl font-bold text-gray-900">
            {ratings.avg.toFixed(1)}
            <span className="text-sm font-medium text-gray-400"> / 5</span>
          </p>
          <p className="text-sm text-gray-500">{plural(ratings.count, 'review')}</p>
        </div>
      </div>
      <ul className="divide-y divide-gray-50 rounded-2xl border border-gray-100 bg-white shadow-sm">
        {ratings.recent.map((review) => (
          <li
            key={`${review.createdAt}-${review.residentName}-${review.rating}`}
            className="px-5 py-4"
          >
            <div className="flex items-center justify-between gap-3">
              <p className="font-medium text-gray-900">{review.residentName}</p>
              <p className="text-sm font-semibold text-amber-600">{review.rating.toFixed(0)} / 5</p>
            </div>
            {review.comment ? <p className="mt-1 text-sm text-gray-600">{review.comment}</p> : null}
            <p className="mt-1 text-xs text-gray-400">{dayLabel(review.createdAt)}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
