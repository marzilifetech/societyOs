'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useId, useState, type FormEvent } from 'react';

import { Button, ChipGroup, Text, TextField, showToast } from '@marzi/ui-web';

import { CareBody, CareHeader } from '@/components/care/chrome';
import { careApi } from '@/lib/care-api';
import {
  DOSE_SLOT_NAMES,
  FREQUENCIES,
  doseTimes,
  medicationError,
  type Frequency,
} from '@/lib/care-health';

import { nativeFieldClass } from '../../_components';

export default function AddMedicationPage() {
  const router = useRouter();
  const qc = useQueryClient();
  const timeIdBase = useId();
  const [name, setName] = useState('');
  const [dosage, setDosage] = useState('');
  const [frequency, setFrequency] = useState<Frequency>('once');
  const [times, setTimes] = useState<string[]>(['08:00', '', '', '']);
  const [tried, setTried] = useState(false);

  const slots = FREQUENCIES.find((f) => f.value === frequency)?.slots ?? 1;
  const error = medicationError(name, dosage);

  const { mutate, isPending } = useMutation({
    mutationFn: () =>
      careApi.post('/health/medications', {
        name: name.trim(),
        dosage: dosage.trim(),
        frequency,
        times: doseTimes(frequency, times),
      }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['medications'] });
      qc.invalidateQueries({ queryKey: ['health-today'] });
      showToast({ message: 'Medicine added', tone: 'success' });
      router.back();
    },
    onError: (err: Error) =>
      showToast({ message: err.message || 'We couldn’t add it. Try again.', tone: 'danger' }),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (!error) mutate();
  };

  return (
    <>
      <CareHeader title="Add a medicine" back />
      <CareBody>
        <form noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
          <TextField
            id="care-med-name"
            label="Medicine name"
            placeholder="For example: Metformin"
            value={name}
            onChangeText={setName}
            error={tried && !name.trim() ? 'Enter the medicine’s name.' : undefined}
            required
          />
          <TextField
            id="care-med-dose"
            label="Dose"
            placeholder="For example: 500 mg"
            value={dosage}
            onChangeText={setDosage}
            error={tried && !dosage.trim() ? 'Enter the dose, for example 500 mg.' : undefined}
            required
          />

          <div className="flex flex-col gap-2">
            <Text variant="label">How often?</Text>
            <ChipGroup
              accessibilityLabel="How often"
              options={FREQUENCIES.map((f) => ({ value: f.value, label: f.label }))}
              value={[frequency]}
              onChange={(v) => v[0] && setFrequency(v[0])}
            />
          </div>

          <fieldset className="flex flex-col gap-3">
            <legend className="text-label text-foreground">Dose times</legend>
            {DOSE_SLOT_NAMES.slice(0, slots).map((slotName, i) => {
              const id = `${timeIdBase}-${slotName}`;
              return (
                <div key={slotName} className="flex items-center gap-3">
                  <Text as="label" htmlFor={id} variant="body" tone="muted" className="w-28">
                    {slotName}
                  </Text>
                  <input
                    id={id}
                    type="time"
                    value={times[i] ?? ''}
                    onChange={(e) => {
                      const next = [...times];
                      next[i] = e.target.value;
                      setTimes(next);
                    }}
                    className={nativeFieldClass}
                  />
                </div>
              );
            })}
          </fieldset>

          <Button type="submit" size="lg" fullWidth loading={isPending}>
            {isPending ? 'Saving…' : 'Save medicine'}
          </Button>
        </form>
      </CareBody>
    </>
  );
}
