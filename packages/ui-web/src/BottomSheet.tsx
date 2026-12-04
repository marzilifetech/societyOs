'use client';

import type { BottomSheetProps } from '@marzi/ui-core';

import { DialogShell } from './DialogShell';

/**
 * A sheet from the bottom of the screen — /care's version of the app's sheet.
 * Always a heading and a visible, named close: a swipe or a tap outside is
 * not something every reader knows to try.
 */
export function BottomSheet({
  visible,
  title,
  children,
  onClose,
  closeLabel = 'Close',
  testID,
}: BottomSheetProps) {
  return (
    <DialogShell
      open={visible}
      onClose={onClose}
      title={title}
      placement="bottom"
      closeLabel={closeLabel}
      testID={testID}
    >
      {children}
    </DialogShell>
  );
}
