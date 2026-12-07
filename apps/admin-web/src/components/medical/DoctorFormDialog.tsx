'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';

import { Button, ChipGroup, Dialog, Text, TextField } from '@marzi/ui-web';

import { api } from '@/lib/api';

export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export type DoctorRecord = {
  id: string;
  name: string;
  designation: string;
  specialty?: string | null;
  qualifications?: string | null;
  availableDays: string[];
  isAvailable: boolean;
  appointmentCount?: number;
};

/**
 * Add a doctor, or edit one. The Medical page and the Doctors page each had
 * their own copy of this form — one with specialty and qualifications, one
 * without — so the same doctor edited from two places sent two different
 * bodies. Every field starts from the doctor's own record, so saving never
 * blanks one the form did not show.
 */
export function DoctorFormDialog({
  doctor,
  onClose,
}: {
  /** null to add a new one. */
  doctor: DoctorRecord | null;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [tried, setTried] = useState(false);
  const [form, setForm] = useState({
    name: doctor?.name ?? '',
    designation: doctor?.designation ?? '',
    specialty: doctor?.specialty ?? '',
    qualifications: doctor?.qualifications ?? '',
    availableDays: doctor?.availableDays ?? [],
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const errors = {
    name: form.name.trim() ? undefined : 'Enter the doctor’s name.',
    designation: form.designation.trim() ? undefined : 'Enter what they practise, like Physician.',
  };

  const save = useMutation({
    mutationFn: () => {
      const body = {
        name: form.name.trim(),
        designation: form.designation.trim(),
        specialty: form.specialty.trim(),
        qualifications: form.qualifications.trim(),
        // Not a column: it lives inside the `schedule` JSON, which the API
        // now maps (it used to hand this straight to Prisma and fail).
        availableDays: form.availableDays,
      };
      return doctor
        ? api.patch(`/medical/admin/medical/staff/${doctor.id}`, body)
        : api.post('/medical/admin/medical/staff', body);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['medical-staff'] });
      toast.success(doctor ? 'Doctor updated' : 'Doctor added');
      onClose();
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  return (
    <Dialog
      open
      onClose={onClose}
      title={doctor ? `Edit ${doctor.name}` : 'Add a doctor'}
      footer={
        <>
          <Button tone="ghost" onPress={onClose}>
            Cancel
          </Button>
          <Button
            loading={save.isPending}
            onPress={() => {
              setTried(true);
              if (!errors.name && !errors.designation) save.mutate();
            }}
          >
            {doctor ? 'Save changes' : 'Add doctor'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-5">
        <TextField
          label="Name"
          value={form.name}
          onChangeText={(t) => set('name', t)}
          placeholder="Dr Meera Iyer"
          error={tried ? errors.name : undefined}
        />
        <TextField
          label="Designation"
          value={form.designation}
          onChangeText={(t) => set('designation', t)}
          placeholder="Physician"
          error={tried ? errors.designation : undefined}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Specialty (optional)"
            value={form.specialty}
            onChangeText={(t) => set('specialty', t)}
            placeholder="Geriatrics"
          />
          <TextField
            label="Qualifications (optional)"
            value={form.qualifications}
            onChangeText={(t) => set('qualifications', t)}
            placeholder="MBBS, MD"
          />
        </div>
        <div className="flex flex-col gap-2">
          <Text variant="label">Days available</Text>
          <ChipGroup
            multiple
            accessibilityLabel="Days available"
            value={form.availableDays}
            onChange={(v) => set('availableDays', v)}
            options={DAYS.map((d) => ({ value: d, label: d }))}
          />
        </div>
      </div>
    </Dialog>
  );
}
