'use client';

import type { ReactNode } from 'react';

import { DialogShell, type DialogSize } from './DialogShell';

export type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children?: ReactNode;
  /** The actions: primary first in the markup. */
  footer?: ReactNode;
  size?: DialogSize;
  closeLabel?: string;
  testID?: string;
};

/**
 * A modal for a task that needs the page's attention (edit a notice, add a
 * resident). Replaces admin-web's hand-rolled Modal, which trapped no focus,
 * returned none, and left the page behind readable. To ASK something, use
 * ConfirmDialog.
 */
export function Dialog({ closeLabel = 'Close', ...props }: DialogProps) {
  return <DialogShell placement="center" closeLabel={closeLabel} {...props} />;
}
