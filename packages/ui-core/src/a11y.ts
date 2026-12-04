/**
 * Accessibility props, built the same way on both platforms.
 *
 * This audience is the one most likely to use a screen reader or larger touch
 * targets; a pressable without a role and a name is invisible to the first and
 * too small for the second.
 */

import { defaultSpaceScale, seniorSpaceScale } from '@marzi/tokens';

export type Scale = 'default' | 'senior';

/** The minimum tap size for the active scale: 48, or 56 in senior mode. */
export function minTarget(scale: Scale): number {
  return scale === 'senior' ? seniorSpaceScale.touchTarget : defaultSpaceScale.touchTarget;
}

/** Role, accessible name and state for anything pressable. */
export function pressableA11y(opts: {
  label: string;
  role?: 'button' | 'link' | 'tab' | 'switch' | 'checkbox' | 'radio';
  disabled?: boolean;
  busy?: boolean;
  selected?: boolean;
  checked?: boolean;
}) {
  return {
    accessibilityRole: opts.role ?? 'button',
    accessibilityLabel: opts.label,
    accessibilityState: {
      disabled: !!opts.disabled,
      busy: !!opts.busy,
      ...(opts.selected !== undefined ? { selected: opts.selected } : {}),
      ...(opts.checked !== undefined ? { checked: opts.checked } : {}),
    },
  } as const;
}
