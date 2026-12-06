'use client';

import { useEffect, useState } from 'react';

import { Button, Checkbox, Dialog, Select, TextField } from '@marzi/ui-web';

import { DateInput } from '@/components/forms/DateInput';
import {
  EMPTY_NOTICE,
  NOTICE_CATEGORIES,
  categoryLabel,
  expiryDateInput,
  type AdminNotice,
  type NoticeForm,
} from '@/lib/notices';

type Props = {
  open: boolean;
  /** The notice being edited; null to write a new one. */
  notice: AdminNotice | null;
  saving: boolean;
  onClose: () => void;
  onSave: (form: NoticeForm) => void;
};

function formFor(notice: AdminNotice | null): NoticeForm {
  if (!notice) return EMPTY_NOTICE;
  return {
    title: notice.title ?? '',
    body: notice.body ?? '',
    category: notice.category ?? 'GENERAL',
    isPinned: notice.isPinned ?? false,
    expiresAt: expiryDateInput(notice.expiresAt),
  };
}

/** Write a new notice or change one: the same fields, in one dialog. */
export function NoticeFormDialog({ open, notice, saving, onClose, onSave }: Props) {
  const [form, setForm] = useState<NoticeForm>(() => formFor(notice));
  useEffect(() => {
    if (open) setForm(formFor(notice));
  }, [open, notice]);

  const editing = notice != null;
  const ready = form.title.trim() !== '' && form.body.trim() !== '';
  const set = <K extends keyof NoticeForm>(key: K, value: NoticeForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editing ? 'Edit notice' : 'New notice'}
      description={
        editing ? undefined : 'Residents see it on the notice board and get a notification.'
      }
      footer={
        <>
          <Button tone="outline" onPress={onClose}>
            Cancel
          </Button>
          <Button onPress={() => onSave(form)} disabled={!ready || saving} loading={saving}>
            {editing ? 'Save changes' : 'Publish notice'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <TextField
          label="Title"
          value={form.title}
          onChangeText={(v) => set('title', v)}
          maxLength={200}
          required
        />
        <TextField
          label="Notice"
          value={form.body}
          onChangeText={(v) => set('body', v)}
          multiline
          rows={5}
          required
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Category"
            value={form.category}
            onChange={(v) => set('category', v)}
            options={NOTICE_CATEGORIES.map((c) => ({ value: c, label: categoryLabel(c) }))}
          />
          <DateInput
            label="Take down after (optional)"
            hint="It stays up until the end of that day."
            value={form.expiresAt}
            onChange={(v) => set('expiresAt', v)}
          />
        </div>
        <Checkbox
          label="Pin to the top of the board"
          description="Emergency notices are pinned automatically."
          value={form.isPinned}
          onValueChange={(v) => set('isPinned', v)}
        />
      </div>
    </Dialog>
  );
}
