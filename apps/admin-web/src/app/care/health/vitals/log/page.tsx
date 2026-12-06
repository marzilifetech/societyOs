'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';

import { showToast } from '@marzi/ui-web';

import { CareHeader, CareBody } from '@/components/care/chrome';
import { Button, Field, Textarea, cn } from '@/components/primitives';
import { careApi } from '@/lib/care-api';

import { VITAL_META, VITAL_TYPES, isVitalType, type VitalType } from '../../_components';

function LogVitalInner() {
  const router = useRouter();
  const qc = useQueryClient();
  const params = useSearchParams();
  const initial = params.get('type');

  const [type, setType] = useState<VitalType>(isVitalType(initial) ? initial : 'bp');
  const [value, setValue] = useState('');
  const [notes, setNotes] = useState('');
  const meta = VITAL_META[type];

  const { mutate, isPending } = useMutation({
    mutationFn: () =>
      careApi.post('/health/vitals', { type, value: value.trim(), notes: notes.trim() }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['vitals'] });
      qc.invalidateQueries({ queryKey: ['vitals-history'] });
      qc.invalidateQueries({ queryKey: ['health-today'] });
      showToast({ message: 'Reading saved', tone: 'success' });
      router.back();
    },
    onError: (err: Error) =>
      showToast({ message: err.message ?? 'Could not save reading.', tone: 'danger' }),
  });

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!value.trim()) {
      showToast({ message: 'Please enter a value.', tone: 'danger' });
      return;
    }
    mutate();
  };

  return (
    <>
      <CareHeader title="Log reading" back />

      <CareBody>
        <form onSubmit={onSubmit} className="space-y-6">
          {/* Vital type */}
          <div>
            <p className="mb-2 text-[13px] font-medium text-gray-800">Vital type</p>
            <div className="grid grid-cols-2 gap-2">
              {VITAL_TYPES.map((t) => {
                const m = VITAL_META[t];
                const active = type === t;
                return (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      setType(t);
                      setValue('');
                    }}
                    className={cn(
                      'flex h-11 items-center justify-center gap-2 rounded-xl border transition-colors',
                      active
                        ? 'border-primary-600 bg-primary-600 text-white'
                        : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
                    )}
                  >
                    <m.Icon className="h-4 w-4" />
                    <span className="text-[13px] font-semibold">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Value */}
          <Field
            label="Reading"
            required
            hint={type === 'bp' ? 'Enter as systolic/diastolic, e.g. 120/80' : undefined}
          >
            <div className="flex h-12 overflow-hidden rounded-xl border border-gray-300 bg-white focus-within:border-primary-500 focus-within:ring-4 focus-within:ring-primary-100">
              <input
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder={meta.placeholder}
                inputMode={type === 'bp' ? 'text' : 'decimal'}
                className="flex-1 px-4 text-[18px] font-bold text-gray-900 outline-none"
                autoFocus
              />
              <span className="flex items-center border-l border-gray-200 bg-gray-50 px-4 text-[13px] text-gray-500">
                {meta.unit}
              </span>
            </div>
          </Field>

          {/* Notes */}
          <Field label="Notes" hint="Optional">
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Any context or notes…"
              rows={3}
            />
          </Field>

          <Button type="submit" fullWidth loading={isPending} className="h-12 rounded-xl">
            {isPending ? 'Saving…' : 'Save reading'}
          </Button>
        </form>
      </CareBody>
    </>
  );
}

export default function LogVitalPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-gray-50" />}>
      <LogVitalInner />
    </Suspense>
  );
}
