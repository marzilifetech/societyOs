'use client';

import { useEffect, useState } from 'react';

import { Banner, Button, Dialog, SegmentedControl, Select, Text, TextField } from '@marzi/ui-web';

import { DateInput } from '@/components/forms/DateInput';
import { toDateTimeLocalValue } from '@/lib/datetime';
import { plural } from '@/lib/display';
import {
  REJECT_REASON_MIN,
  canAddResident,
  flatOptionLabel,
  rejectReasonError,
  type FlatOption,
} from '@/lib/residents';

// ─── Add a resident ──────────────────────────────────────────────────────────

export type AddResidentForm = {
  name: string;
  email: string;
  phone: string;
  flatId: string;
  type: 'OWNER' | 'TENANT';
  dateOfBirth: string;
};

const EMPTY_RESIDENT: AddResidentForm = {
  name: '',
  email: '',
  phone: '',
  flatId: '',
  type: 'TENANT',
  dateOfBirth: '',
};

type AddProps = {
  open: boolean;
  flats: FlatOption[] | undefined;
  saving: boolean;
  onClose: () => void;
  onSave: (form: AddResidentForm) => void;
};

/**
 * Add one person by hand. The backend creates them waiting for approval
 * (createResident sets PENDING), so they land under "To approve".
 */
export function AddResidentDialog({ open, flats, saving, onClose, onSave }: AddProps) {
  const [form, setForm] = useState<AddResidentForm>(EMPTY_RESIDENT);
  useEffect(() => {
    if (open) setForm(EMPTY_RESIDENT);
  }, [open]);
  const set = <K extends keyof AddResidentForm>(key: K, value: AddResidentForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Add a resident"
      description="They are added as waiting for approval. Approve them under To approve to let them into the app."
      footer={
        <>
          <Button
            onPress={() => onSave(form)}
            disabled={!canAddResident(form) || saving}
            loading={saving}
          >
            Add resident
          </Button>
          <Button tone="outline" onPress={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <TextField
          label="Full name"
          value={form.name}
          onChangeText={(v) => set('name', v)}
          autoComplete="name"
          required
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Phone"
            value={form.phone}
            onChangeText={(v) => set('phone', v)}
            keyboardType="phone-pad"
            placeholder="+91 98765 43210"
            required
          />
          <TextField
            label="Email (optional)"
            value={form.email}
            onChangeText={(v) => set('email', v)}
            keyboardType="email-address"
          />
        </div>
        {flats && flats.length > 0 ? (
          <Select
            label="Flat"
            value={form.flatId || null}
            onChange={(v) => set('flatId', v)}
            placeholder="Choose a flat"
            options={flats.map((f) => ({ value: f.id, label: flatOptionLabel(f) }))}
            required
          />
        ) : (
          <Banner
            tone="warning"
            title={flats ? 'No flats set up yet' : 'Loading flats…'}
            body={
              flats
                ? 'Add the society’s flats under Flats first, then come back to add residents.'
                : undefined
            }
          />
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Lives there as"
            value={form.type}
            onChange={(v) => set('type', v)}
            options={[
              { value: 'TENANT', label: 'Tenant' },
              { value: 'OWNER', label: 'Owner' },
            ]}
          />
          <DateInput
            label="Date of birth (optional)"
            hint="For birthday wishes on the dashboard."
            value={form.dateOfBirth}
            max={toDateTimeLocalValue(new Date()).slice(0, 10)}
            onChange={(v) => set('dateOfBirth', v)}
          />
        </div>
      </div>
    </Dialog>
  );
}

// ─── Message residents ───────────────────────────────────────────────────────

type BulkTarget = 'ALL_ACTIVE' | 'SELECTED';

type BulkProps = {
  open: boolean;
  selectedCount: number;
  sending: boolean;
  onClose: () => void;
  onSend: (target: BulkTarget, message: string) => void;
};

/** A push to everyone active, or to the people ticked in the table. */
export function BulkMessageDialog({ open, selectedCount, sending, onClose, onSend }: BulkProps) {
  const [target, setTarget] = useState<BulkTarget>('ALL_ACTIVE');
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!open) return;
    setMessage('');
    setTarget(selectedCount > 0 ? 'SELECTED' : 'ALL_ACTIVE');
  }, [open, selectedCount]);

  const noneSelected = target === 'SELECTED' && selectedCount === 0;
  const ready = message.trim() !== '' && !noneSelected;

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Message residents"
      description="It arrives as a notification, and stays in their app's inbox."
      footer={
        <>
          <Button
            onPress={() => onSend(target, message.trim())}
            disabled={!ready || sending}
            loading={sending}
          >
            Send message
          </Button>
          <Button tone="outline" onPress={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <Text as="span" variant="label">
            Send to
          </Text>
          <SegmentedControl<BulkTarget>
            accessibilityLabel="Send to"
            value={target}
            onChange={setTarget}
            options={[
              { value: 'ALL_ACTIVE', label: 'Everyone active' },
              { value: 'SELECTED', label: `Ticked (${selectedCount})` },
            ]}
          />
          {noneSelected ? (
            <Text variant="caption" tone="muted">
              Close this, tick people in the table, then come back.
            </Text>
          ) : null}
        </div>
        <TextField
          label="Message"
          value={message}
          onChangeText={setMessage}
          multiline
          rows={4}
          // The backend's own limit (BulkMessageDto).
          maxLength={1000}
          hint={`${message.length} of 1000 characters`}
          required
        />
      </div>
    </Dialog>
  );
}

// ─── Make someone an admin ───────────────────────────────────────────────────

export type AdminRoleOption = {
  id: string;
  key: string;
  name: string;
  description?: string | null;
};

type GrantProps = {
  name: string | null;
  roles: AdminRoleOption[] | undefined;
  saving: boolean;
  onClose: () => void;
  onGrant: (roleKey: string) => void;
};

/**
 * Committee members are residents too: admin access is added alongside the
 * resident account, never instead of it. Same operation as Settings › Admins,
 * with the person already chosen.
 */
export function GrantAdminDialog({ name, roles, saving, onClose, onGrant }: GrantProps) {
  const [roleKey, setRoleKey] = useState('');
  useEffect(() => {
    if (name) setRoleKey('');
  }, [name]);
  const role = roles?.find((r) => r.key === roleKey);

  return (
    <Dialog
      open={name !== null}
      onClose={onClose}
      title={`Make ${name ?? 'this resident'} a society admin`}
      description="They keep their flat, bills, visitors and everything else in the resident app."
      footer={
        <>
          <Button onPress={() => onGrant(roleKey)} disabled={!roleKey || saving} loading={saving}>
            Give admin access
          </Button>
          <Button tone="outline" onPress={onClose}>
            Cancel
          </Button>
        </>
      }
    >
      <Select
        label="Admin role"
        value={roleKey || null}
        onChange={setRoleKey}
        placeholder={roles ? 'Choose a role' : 'Loading roles…'}
        options={(roles ?? []).map((r) => ({ value: r.key, label: r.name }))}
        hint={role?.description ?? undefined}
        disabled={!roles}
      />
    </Dialog>
  );
}

// ─── Turn someone away ───────────────────────────────────────────────────────

type RejectProps = {
  name: string | null;
  saving: boolean;
  onClose: () => void;
  onReject: (reason: string) => void;
};

/** The reason is sent to the person, so it says what to fix. */
export function RejectResidentDialog({ name, saving, onClose, onReject }: RejectProps) {
  const [reason, setReason] = useState('');
  useEffect(() => {
    if (name) setReason('');
  }, [name]);
  const error = rejectReasonError(reason);
  const ready = reason.trim().length >= REJECT_REASON_MIN;

  return (
    <Dialog
      open={name !== null}
      onClose={onClose}
      title={`Turn away ${name ?? 'this request'}?`}
      description="They are told why, so they can correct it and ask again."
      footer={
        <>
          <Button
            tone="destructive"
            onPress={() => onReject(reason.trim())}
            disabled={!ready || saving}
            loading={saving}
          >
            Reject request
          </Button>
          <Button tone="outline" onPress={onClose}>
            Keep waiting
          </Button>
        </>
      }
    >
      <TextField
        label="Reason"
        value={reason}
        onChangeText={setReason}
        multiline
        rows={4}
        maxLength={500}
        placeholder="For example: the flat number does not match our records."
        hint={error ? undefined : `At least ${plural(REJECT_REASON_MIN, 'character')}.`}
        error={error ?? undefined}
        required
      />
    </Dialog>
  );
}
