'use client';

import { useRef } from 'react';

import type { ConfirmDialogProps } from '@marzi/ui-core';

import { Button } from './Button';
import { DialogShell } from './DialogShell';

/**
 * Ask before anything irreversible. An alertdialog that opens on Cancel — the
 * safe choice — and that only its buttons or Escape (which cancels) can
 * answer; a stray click outside does nothing. Confirm is destructive when the
 * action cannot be undone.
 */
export function ConfirmDialog({
  visible,
  title,
  body,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
  testID,
}: ConfirmDialogProps) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  return (
    <DialogShell
      open={visible}
      onClose={onCancel}
      title={title}
      description={body}
      placement="center"
      size="sm"
      alert
      initialFocus={cancelRef}
      testID={testID}
      footer={
        <>
          <Button
            tone={destructive ? 'destructive' : 'primary'}
            fullWidth
            onPress={onConfirm}
            className="sm:w-auto"
          >
            {confirmLabel}
          </Button>
          <Button ref={cancelRef} tone="outline" fullWidth onPress={onCancel} className="sm:w-auto">
            {cancelLabel}
          </Button>
        </>
      }
    />
  );
}
