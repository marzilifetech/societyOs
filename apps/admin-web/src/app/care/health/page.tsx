'use client';

import { useQuery } from '@tanstack/react-query';
import { Activity, Pill, FolderOpen, Plus, ChevronRight, CheckCircle2, Check } from 'lucide-react';
import Link from 'next/link';

import { CareHeader, CareBody, BottomNav } from '@/components/care/chrome';
import { cn } from '@/components/primitives';
import { careApi } from '@/lib/care-api';

import {
  VITAL_META,
  VITAL_TYPES,
  cardClass,
  LoadingRows,
  ErrorRetry,
  type VitalType,
} from './_components';

interface VitalsSummary {
  bp?: { systolic: number; diastolic: number; recordedAt: string };
  sugar?: { value: number; recordedAt: string };
  weight?: { value: number; recordedAt: string };
  spo2?: { value: number; recordedAt: string };
}

interface MedReminder {
  id: string;
  name: string;
  dosage: string;
  time: string;
  taken: boolean;
}

interface TodaySummary {
  vitals: VitalsSummary;
  medications: MedReminder[];
}

const QUICK_LINKS = [
  {
    href: '/care/health/vitals',
    label: 'Vitals',
    desc: 'Track & log',
    Icon: Activity,
    tile: 'bg-red-50 text-red-600',
  },
  {
    href: '/care/health/medications',
    label: 'Medications',
    desc: "Today's reminders",
    Icon: Pill,
    tile: 'bg-amber-50 text-amber-700',
  },
  {
    href: '/care/health/records',
    label: 'Records',
    desc: 'Reports & documents',
    Icon: FolderOpen,
    tile: 'bg-sky-50 text-sky-700',
  },
] as const;

function vitalDisplay(type: VitalType, v: VitalsSummary): string {
  if (type === 'bp') return v.bp ? `${v.bp.systolic}/${v.bp.diastolic}` : '—';
  if (type === 'sugar') return v.sugar ? String(v.sugar.value) : '—';
  if (type === 'weight') return v.weight ? String(v.weight.value) : '—';
  return v.spo2 ? String(v.spo2.value) : '—';
}

export default function HealthHubPage() {
  const { data, isLoading, isError, refetch } = useQuery<TodaySummary>({
    queryKey: ['health-today'],
    queryFn: () => careApi.get<TodaySummary>('/health/today'),
  });

  return (
    <>
      <CareHeader title="Health" subtitle="Your wellness at a glance" />

      <CareBody>
        {/* Quick links */}
        <div className="mb-6 grid grid-cols-3 gap-3">
          {QUICK_LINKS.map((q) => (
            <Link
              key={q.href}
              href={q.href}
              className={cn(
                cardClass,
                'flex flex-col items-center p-3 text-center transition-colors active:bg-gray-50',
              )}
            >
              <div className={cn('flex h-10 w-10 items-center justify-center rounded-xl', q.tile)}>
                <q.Icon className="h-5 w-5" />
              </div>
              <p className="mt-2 text-[12px] font-semibold leading-tight text-gray-900">
                {q.label}
              </p>
            </Link>
          ))}
        </div>

        {/* Today's vitals */}
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[15px] font-semibold text-gray-950">Today&apos;s vitals</h2>
          <Link
            href="/care/health/vitals/log"
            className="inline-flex items-center gap-1 text-[13px] font-medium text-primary-600"
          >
            <Plus className="h-3.5 w-3.5" /> Log
          </Link>
        </div>

        {isLoading && <LoadingRows count={2} className="mb-6" />}
        {isError && <ErrorRetry onRetry={() => refetch()} />}

        {data && (
          <>
            <div className="mb-6 grid grid-cols-2 gap-3">
              {VITAL_TYPES.map((type) => {
                const meta = VITAL_META[type];
                return (
                  <Link
                    key={type}
                    href={`/care/health/vitals?tab=${type}`}
                    className={cn(cardClass, 'p-4 transition-colors active:bg-gray-50')}
                  >
                    <div
                      className={cn(
                        'flex h-9 w-9 items-center justify-center rounded-xl',
                        meta.tile,
                      )}
                    >
                      <meta.Icon className="h-5 w-5" />
                    </div>
                    <p className="mt-2 text-[20px] font-bold leading-none text-gray-950">
                      {vitalDisplay(type, data.vitals)}
                    </p>
                    <p className="mt-1 text-[11px] text-gray-400">{meta.unit}</p>
                    <p className="mt-0.5 text-[12px] text-gray-500">{meta.label}</p>
                  </Link>
                );
              })}
            </div>

            {/* Medications today */}
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-gray-950">Medications today</h2>
              <Link
                href="/care/health/medications"
                className="text-[13px] font-medium text-primary-600"
              >
                See all
              </Link>
            </div>

            {data.medications.length === 0 ? (
              <div className={cn(cardClass, 'flex flex-col items-center p-6 text-center')}>
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
                  <CheckCircle2 className="h-6 w-6" />
                </div>
                <p className="text-[13px] text-gray-500">No medications scheduled</p>
              </div>
            ) : (
              <ul className="space-y-3">
                {data.medications.map((med) => (
                  <li key={med.id} className={cn(cardClass, 'flex items-center gap-3 px-4 py-3.5')}>
                    <span
                      className={cn(
                        'flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2',
                        med.taken ? 'border-primary-500 bg-primary-50' : 'border-gray-300',
                      )}
                    >
                      {med.taken && <Check className="h-3.5 w-3.5 text-primary-600" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-gray-950">{med.name}</p>
                      <p className="text-[12px] text-gray-500">
                        {med.dosage} · {med.time}
                      </p>
                    </div>
                    {med.taken && (
                      <span className="text-[12px] font-medium text-primary-600">Taken</span>
                    )}
                    {!med.taken && <ChevronRight className="h-4 w-4 text-gray-300" />}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </CareBody>

      <BottomNav />
    </>
  );
}
