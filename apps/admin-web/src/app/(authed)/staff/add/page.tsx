'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, CheckCircle2 } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';

import {
  Button,
  Card,
  ChipGroup,
  DateField,
  Heading,
  PageHeader,
  Select,
  Text,
  TextField,
  TextLink,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import { nationalNumber, spacedNumber } from '@/lib/phone-input';
import { EMPTY_NEW_STAFF, newStaffErrors, newStaffPayload, type NewStaffForm } from '@/lib/staff';

const DESIGNATIONS = [
  'Security Guard',
  'Housekeeping',
  'Electrician',
  'Plumber',
  'Gardener',
  'Manager',
  'Accountant',
  'Receptionist',
].map((d) => ({ value: d, label: d }));

const AREAS = [
  { value: 'SECURITY', label: 'Security' },
  { value: 'HOUSEKEEPING', label: 'Housekeeping' },
  { value: 'MAINTENANCE', label: 'Maintenance' },
  { value: 'ADMIN', label: 'Admin' },
  { value: 'MEDICAL', label: 'Medical' },
];

/** A Select needs a value for "none"; the form keeps '' for it. */
const NONE = 'NONE';

const GENDERS = [
  { value: NONE, label: 'Not specified' },
  { value: 'MALE', label: 'Male' },
  { value: 'FEMALE', label: 'Female' },
  { value: 'OTHER', label: 'Other' },
];

const today = () => new Date().toISOString().slice(0, 10);

function Added({ name, onAnother }: { name: string; onAnother: () => void }) {
  return (
    <Card padding="lg">
      <div className="flex flex-col items-center gap-4 py-6 text-center">
        <CheckCircle2 aria-hidden="true" className="size-16 text-tone-success-ink" />
        <Heading level={2}>{name} has been added</Heading>
        <Text tone="muted">They can now sign in to the staff app with their mobile number.</Text>
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild>
            <Link href="/staff">See all staff</Link>
          </Button>
          <Button tone="outline" onPress={onAnother}>
            Add someone else
          </Button>
        </div>
      </div>
    </Card>
  );
}

export default function AddStaffPage() {
  const qc = useQueryClient();
  const [form, setForm] = useState<NewStaffForm>(EMPTY_NEW_STAFF);
  const [tried, setTried] = useState(false);
  const [added, setAdded] = useState<string | null>(null);
  const set = <K extends keyof NewStaffForm>(key: K, value: NewStaffForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const errors = newStaffErrors(form);
  const shown = (e: string | undefined) => (tried ? e : undefined);

  const mutation = useMutation({
    mutationFn: () => api.post('/admin/staff', newStaffPayload(form)),
    onSuccess: () => {
      setAdded(form.name.trim());
      toast.success('Staff member added');
      void qc.invalidateQueries({ queryKey: ['admin-staff'] });
    },
    onError: (err: Error) => toast.error(err.message || 'Not added. Please try again.'),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (Object.keys(errors).length) return;
    mutation.mutate();
  }

  return (
    <div className="flex max-w-2xl flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Add staff"
        description="They sign in to the staff app with this mobile number."
        back={
          <TextLink asChild>
            <Link href="/staff">
              <ArrowLeft aria-hidden="true" className="size-5" />
              Staff
            </Link>
          </TextLink>
        }
      />

      {added !== null ? (
        <Added
          name={added}
          onAnother={() => {
            setForm(EMPTY_NEW_STAFF);
            setTried(false);
            setAdded(null);
          }}
        />
      ) : (
        <Card padding="lg">
          <form noValidate onSubmit={submit} className="flex flex-col gap-5">
            <TextField
              label="Full name"
              value={form.name}
              onChangeText={(t) => set('name', t)}
              placeholder="Rajesh Kumar"
              autoComplete="off"
              error={shown(errors.name)}
            />
            <TextField
              label="Mobile number"
              prefix="+91"
              keyboardType="phone-pad"
              value={form.phone}
              onChangeText={(t) => {
                const national = nationalNumber(t);
                set('phone', national.length === 10 ? spacedNumber(national).slice(4) : t);
              }}
              placeholder="98765 43210"
              error={shown(errors.phone)}
            />
            <Select
              label="Designation"
              value={form.designation || null}
              onChange={(v) => set('designation', v)}
              options={DESIGNATIONS}
              placeholder="Choose a designation"
              error={shown(errors.designation)}
            />
            <div className="flex flex-col gap-2">
              <Text variant="label">Areas of work (optional)</Text>
              <ChipGroup
                multiple
                accessibilityLabel="Areas of work"
                value={form.categories}
                onChange={(v) => set('categories', v)}
                options={AREAS}
              />
              <Text variant="caption" tone="muted">
                Service requests in these areas are suggested to them.
              </Text>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <TextField
                label="Monthly salary (optional)"
                prefix="₹"
                keyboardType="number-pad"
                value={form.salary}
                onChangeText={(t) => set('salary', t)}
                placeholder="25000"
                error={shown(errors.salary)}
              />
              <Select
                label="Department (optional)"
                value={form.department || NONE}
                onChange={(v) => set('department', v === NONE ? '' : v)}
                options={[{ value: NONE, label: 'None' }, ...AREAS]}
              />
              <Select
                label="Gender (optional)"
                value={form.gender || NONE}
                onChange={(v) => set('gender', v === NONE ? '' : v)}
                options={GENDERS}
              />
              <DateField
                label="Date of birth (optional)"
                value={form.dateOfBirth}
                onChangeText={(t) => set('dateOfBirth', t)}
                max={today()}
              />
            </div>
            <div>
              <Button type="submit" size="lg" loading={mutation.isPending}>
                Add staff member
              </Button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
