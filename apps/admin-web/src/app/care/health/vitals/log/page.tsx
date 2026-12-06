'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';

import { Button, SegmentedControl, TextField, showToast } from '@marzi/ui-web';

import { CareBody, CareHeader } from '@/components/care/chrome';
import { careApi } from '@/lib/care-api';
import { VITAL_TYPES, isVitalType, vitalError, type VitalType } from '@/lib/care-health';

import { VITAL_META } from '../../_components';

const TABS = VITAL_TYPES.map((t) => ({ value: t, label: VITAL_META[t].short }));

function LogVitalInner() {
  const router = useRouter();
  const qc = useQueryClient();
  const params = useSearchParams();
  const initial = params.get('type');

  const [type, setType] = useState<VitalType>(isVitalType(initial) ? initial : 'bp');
  const [value, setValue] = useState('');
  const [notes, setNotes] = useState('');
  // The error shows once the reader has left the field or tried to save,
  // not while they are still typing the first digit.
  const [touched, setTouched] = useState(false);
  const meta = VITAL_META[type];
  const error = vitalError(type, value);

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
      showToast({ message: err.message || 'We couldn’t save that. Try again.', tone: 'danger' }),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!error) mutate();
  };

  return (
    <>
      <CareHeader title="Add a reading" back />
      <CareBody>
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
          <SegmentedControl
            accessibilityLabel="What are you recording?"
            options={TABS}
            value={type}
            onChange={(t) => {
              setType(t);
              setValue('');
              setTouched(false);
            }}
          />
          <TextField
            id="care-vital-value"
            label={`${meta.label} (${meta.unit})`}
            hint={type === 'bp' ? 'Top number, a slash, then the bottom number.' : undefined}
            placeholder={meta.placeholder}
            keyboardType={type === 'sugar' || type === 'spo2' ? 'number-pad' : 'default'}
            value={value}
            onChangeText={setValue}
            onBlur={() => setTouched(true)}
            error={touched && error ? error : undefined}
            required
          />
          <TextField
            id="care-vital-notes"
            label="Notes (optional)"
            placeholder="For example: after breakfast"
            value={notes}
            onChangeText={setNotes}
            rows={3}
            multiline
          />
          <Button type="submit" size="lg" fullWidth loading={isPending}>
            {isPending ? 'Saving…' : 'Save reading'}
          </Button>
        </form>
      </CareBody>
    </>
  );
}

export default function LogVitalPage() {
  return (
    <Suspense fallback={<CareHeader title="Add a reading" back />}>
      <LogVitalInner />
    </Suspense>
  );
}
