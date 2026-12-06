'use client';

import { useEffect, useState } from 'react';

import { Button, Dialog, Text, TextField } from '@marzi/ui-web';

import { DateInput } from '@/components/forms/DateInput';
import { toDateTimeLocalValue } from '@/lib/datetime';
import type { ResidentEditForm } from '@/lib/residents';

import type { ResidentDetail } from './useResidentDetail';

function formFor(r: ResidentDetail): ResidentEditForm {
  return {
    dateOfBirth: r.dateOfBirth ? r.dateOfBirth.slice(0, 10) : '',
    roleNote: r.roleNote ?? '',
    emergencyName: r.emergencyContact?.name ?? '',
    emergencyPhone: r.emergencyContact?.phone ?? '',
  };
}

type Props = {
  resident: ResidentDetail;
  open: boolean;
  saving: boolean;
  onClose: () => void;
  onSave: (form: ResidentEditForm) => void;
};

/**
 * What the console may change about a resident. Name and phone are theirs to
 * change in the app; the phone number is how they sign in.
 */
export function EditResidentDialog({ resident, open, saving, onClose, onSave }: Props) {
  const [form, setForm] = useState<ResidentEditForm>(() => formFor(resident));
  useEffect(() => {
    if (open) setForm(formFor(resident));
  }, [open, resident]);
  const set = <K extends keyof ResidentEditForm>(key: K, value: ResidentEditForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={`Edit ${resident.name ?? 'resident'}`}
      description="Leave a field empty to remove it."
      footer={
        <>
          <Button onPress={() => onSave(form)} disabled={saving} loading={saving}>
            Save changes
          </Button>
          <Button tone="outline" onPress={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <DateInput
            label="Date of birth"
            value={form.dateOfBirth}
            max={toDateTimeLocalValue(new Date()).slice(0, 10)}
            onChange={(v) => set('dateOfBirth', v)}
          />
          <TextField
            label="Role in the society"
            placeholder="For example: Treasurer"
            value={form.roleNote}
            onChangeText={(v) => set('roleNote', v)}
            maxLength={100}
          />
        </div>
        <Text as="span" variant="label">
          Emergency contact
        </Text>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Name"
            value={form.emergencyName}
            onChangeText={(v) => set('emergencyName', v)}
            autoComplete="off"
          />
          <TextField
            label="Phone"
            value={form.emergencyPhone}
            onChangeText={(v) => set('emergencyPhone', v)}
            keyboardType="phone-pad"
            placeholder="+91 98765 43210"
            autoComplete="off"
          />
        </div>
      </div>
    </Dialog>
  );
}
