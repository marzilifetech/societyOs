'use client';

import { useCallback, useRef, useState, type ReactElement } from 'react';

import type { ConfirmDialogProps } from '@marzi/ui-core';

import { ConfirmDialog } from './ConfirmDialog';

export type ConfirmOptions = Pick<
  ConfirmDialogProps,
  'title' | 'body' | 'confirmLabel' | 'cancelLabel' | 'destructive'
>;

/**
 * `window.confirm`, in the design system: `await confirm({...})` is true on
 * confirm, false on Cancel or Escape. Render the returned dialog once, where
 * the page renders. The browser's own box ignored the type scale, could not
 * say which button was destructive, and some browsers let it be silenced.
 *
 * A second question while one is open answers the first "no", so no caller
 * is left awaiting forever.
 */
export function useConfirm(): [(options: ConfirmOptions) => Promise<boolean>, ReactElement] {
  // The words stay after closing, so the dialog does not go blank on its way out.
  const [asked, setAsked] = useState<{ options: ConfirmOptions; open: boolean } | null>(null);
  const pending = useRef<((ok: boolean) => void) | null>(null);

  const confirm = useCallback(
    (options: ConfirmOptions) =>
      new Promise<boolean>((resolve) => {
        pending.current?.(false);
        pending.current = resolve;
        setAsked({ options, open: true });
      }),
    [],
  );

  const answer = (ok: boolean) => {
    pending.current?.(ok);
    pending.current = null;
    setAsked((a) => (a ? { ...a, open: false } : a));
  };

  const dialog = (
    <ConfirmDialog
      visible={asked?.open ?? false}
      title={asked?.options.title ?? ''}
      body={asked?.options.body}
      confirmLabel={asked?.options.confirmLabel ?? 'Confirm'}
      cancelLabel={asked?.options.cancelLabel}
      destructive={asked?.options.destructive}
      onConfirm={() => answer(true)}
      onCancel={() => answer(false)}
    />
  );
  return [confirm, dialog];
}
