'use client';

import { useEffect, useState } from 'react';

import { Button, ConfirmDialog, Dialog, Select, TextField } from '@marzi/ui-web';

import { DateInput } from '@/components/forms/DateInput';
import { EMPTY_PUSH, pushSummary, type PushForm, type PushTarget } from '@/lib/notices';

type Props = {
  open: boolean;
  sending: boolean;
  onClose: () => void;
  onSend: (form: PushForm) => void;
};

const TARGETS: { value: PushTarget; label: string }[] = [
  { value: 'ALL', label: 'All residents' },
  { value: 'BLOCK', label: 'Specific blocks' },
  { value: 'FLAT', label: 'Specific flats' },
  { value: 'INDIVIDUAL', label: 'Specific users (by user ID)' },
];

const IDS_LABEL: Record<Exclude<PushTarget, 'ALL'>, string> = {
  BLOCK: 'Block names',
  FLAT: 'Flat numbers',
  INDIVIDUAL: 'User IDs',
};

/** A push notification without a notice: write it, choose who and when, confirm. */
export function PushDialog({ open, sending, onClose, onSend }: Props) {
  const [form, setForm] = useState<PushForm>(EMPTY_PUSH);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    if (open) {
      setForm(EMPTY_PUSH);
      setConfirming(false);
    }
  }, [open]);

  const set = <K extends keyof PushForm>(key: K, value: PushForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));
  const needsIds = form.targetType !== 'ALL';
  const ready =
    form.title.trim() !== '' &&
    form.body.trim() !== '' &&
    (!needsIds || form.targetIds.trim() !== '');

  return (
    <>
      <Dialog
        open={open && !confirming}
        onClose={onClose}
        title="Send a push notification"
        description="It goes to phones only; it does not appear on the notice board."
        footer={
          <>
            <Button
              onPress={() => setConfirming(true)}
              disabled={!ready || sending}
              loading={sending}
            >
              {form.scheduledAt ? 'Schedule…' : 'Send…'}
            </Button>
            <Button tone="outline" onPress={onClose}>
              Cancel
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <TextField
            label="Title"
            value={form.title}
            onChangeText={(v) => set('title', v)}
            maxLength={100}
            required
          />
          <TextField
            label="Message"
            value={form.body}
            onChangeText={(v) => set('body', v)}
            multiline
            rows={3}
            required
          />
          <Select
            label="Send to"
            value={form.targetType}
            onChange={(v) => set('targetType', v)}
            options={TARGETS}
          />
          {needsIds ? (
            <TextField
              label={IDS_LABEL[form.targetType as Exclude<PushTarget, 'ALL'>]}
              hint="Separate them with commas."
              value={form.targetIds}
              onChangeText={(v) => set('targetIds', v)}
              required
            />
          ) : null}
          <DateInput
            type="datetime-local"
            label="Send at (optional)"
            hint="Leave empty to send now. A time already past sends now."
            value={form.scheduledAt}
            onChange={(v) => set('scheduledAt', v)}
          />
        </div>
      </Dialog>
      <ConfirmDialog
        visible={open && confirming}
        title={pushSummary(form)}
        body="A push notification cannot be called back once it is sent."
        confirmLabel={form.scheduledAt ? 'Schedule it' : 'Send it'}
        cancelLabel="Go back"
        onConfirm={() => {
          setConfirming(false);
          onSend(form);
        }}
        onCancel={() => setConfirming(false)}
      />
    </>
  );
}
