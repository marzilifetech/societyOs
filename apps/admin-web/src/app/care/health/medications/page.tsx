'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Check,
  Sunrise,
  Sun,
  Sunset,
  Moon,
  Pill,
  ChevronDown,
  ChevronUp,
  type LucideIcon,
} from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { showToast } from '@marzi/ui-web';

import { CareHeader, CareBody } from '@/components/care/chrome';
import { Button, cn } from '@/components/primitives';
import { careApi } from '@/lib/care-api';

import { LoadingRows, ErrorRetry, cardClass } from '../_components';

interface DoseEntry {
  id: string;
  medicationId: string;
  name: string;
  dosage: string;
  time: string;
  taken: boolean;
}

interface Medication {
  id: string;
  name: string;
  dosage: string;
  frequency: string;
  times: string[];
}

type Slot = 'morning' | 'afternoon' | 'evening' | 'night';

interface MedData {
  todayDoses: Record<Slot, DoseEntry[]>;
  allMedications: Medication[];
}

const SLOTS: { key: Slot; label: string; Icon: LucideIcon; tint: string }[] = [
  { key: 'morning', label: 'Morning', Icon: Sunrise, tint: 'text-amber-500' },
  { key: 'afternoon', label: 'Afternoon', Icon: Sun, tint: 'text-orange-500' },
  { key: 'evening', label: 'Evening', Icon: Sunset, tint: 'text-violet-500' },
  { key: 'night', label: 'Night', Icon: Moon, tint: 'text-indigo-600' },
];

export default function MedicationsPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const [showAll, setShowAll] = useState(false);

  const { data, isLoading, isError, refetch } = useQuery<MedData>({
    queryKey: ['medications'],
    queryFn: () => careApi.get<MedData>('/health/medications/today'),
  });

  const { mutate: toggleDose, isPending: toggling } = useMutation({
    mutationFn: ({ id, taken }: { id: string; taken: boolean }) =>
      careApi.patch(`/health/medications/doses/${id}`, { taken }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medications'] });
      qc.invalidateQueries({ queryKey: ['health-today'] });
    },
    onError: (err: Error) =>
      showToast({ message: err.message ?? 'Could not update dose.', tone: 'danger' }),
  });

  const noDoses = data ? SLOTS.every((s) => data.todayDoses[s.key].length === 0) : false;

  return (
    <>
      <CareHeader
        title="Medications"
        back
        right={
          <Button
            size="sm"
            leadingIcon={<Plus className="h-4 w-4" />}
            onClick={() => router.push('/care/health/medications/add')}
          >
            Add
          </Button>
        }
      />

      <CareBody>
        {isLoading && <LoadingRows />}
        {isError && <ErrorRetry message="Could not load medications." onRetry={() => refetch()} />}

        {data && (
          <>
            {noDoses ? (
              <div className={cn(cardClass, 'mb-4 flex flex-col items-center p-8 text-center')}>
                <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-50 text-primary-600">
                  <Pill className="h-7 w-7" />
                </div>
                <p className="mb-1 text-[14px] font-semibold text-gray-900">No medications today</p>
                <p className="text-[13px] text-gray-500">Tap Add to register a medication.</p>
              </div>
            ) : (
              <>
                <h2 className="mb-3 text-[15px] font-semibold text-gray-950">
                  Today&apos;s schedule
                </h2>
                {SLOTS.map((slot) => {
                  const doses = data.todayDoses[slot.key];
                  if (!doses || doses.length === 0) return null;
                  return (
                    <div key={slot.key} className="mb-5">
                      <div className="mb-2 flex items-center gap-2">
                        <slot.Icon className={cn('h-4 w-4', slot.tint)} />
                        <span className="text-[13px] font-semibold text-gray-500">
                          {slot.label}
                        </span>
                      </div>
                      <ul className="space-y-3">
                        {doses.map((dose) => (
                          <li key={dose.id}>
                            <button
                              onClick={() => toggleDose({ id: dose.id, taken: !dose.taken })}
                              disabled={toggling}
                              className={cn(
                                cardClass,
                                'flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors active:bg-gray-50 disabled:opacity-60',
                              )}
                            >
                              <span
                                className={cn(
                                  'flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2',
                                  dose.taken
                                    ? 'border-primary-500 bg-primary-50'
                                    : 'border-gray-300',
                                )}
                              >
                                {dose.taken && <Check className="h-4 w-4 text-primary-600" />}
                              </span>
                              <span className="min-w-0 flex-1">
                                <span
                                  className={cn(
                                    'block truncate text-[14px] font-semibold text-gray-950',
                                    dose.taken && 'line-through opacity-60',
                                  )}
                                >
                                  {dose.name}
                                </span>
                                <span className="block text-[12px] text-gray-500">
                                  {dose.dosage} · {dose.time}
                                </span>
                              </span>
                              {dose.taken && (
                                <span className="shrink-0 text-[12px] font-medium text-primary-600">
                                  Taken
                                </span>
                              )}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </>
            )}

            {/* All medications */}
            <button
              onClick={() => setShowAll((s) => !s)}
              className={cn(cardClass, 'mb-3 flex w-full items-center justify-between px-4 py-3.5')}
            >
              <span className="text-[14px] font-semibold text-gray-950">
                All medications ({data.allMedications.length})
              </span>
              {showAll ? (
                <ChevronUp className="h-4 w-4 text-primary-600" />
              ) : (
                <ChevronDown className="h-4 w-4 text-primary-600" />
              )}
            </button>

            {showAll && (
              <ul className="space-y-3">
                {data.allMedications.length === 0 ? (
                  <li className={cn(cardClass, 'px-4 py-4 text-center text-[13px] text-gray-500')}>
                    No medications registered yet.
                  </li>
                ) : (
                  data.allMedications.map((med) => (
                    <li
                      key={med.id}
                      className={cn(cardClass, 'flex items-center gap-3 px-4 py-3.5')}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-600">
                        <Pill className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[14px] font-semibold text-gray-950">
                          {med.name}
                        </p>
                        <p className="text-[12px] text-gray-500">
                          {med.dosage} · {med.frequency}
                        </p>
                        {med.times.length > 0 && (
                          <p className="mt-0.5 text-[11px] text-gray-400">
                            Times: {med.times.join(', ')}
                          </p>
                        )}
                      </div>
                    </li>
                  ))
                )}
              </ul>
            )}
          </>
        )}
      </CareBody>
    </>
  );
}
