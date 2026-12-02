/**
 * The component contracts. Declared ONCE, here, and satisfied by both
 * renderers.
 *
 * WHY THIS FILE IS THE POINT OF THE WHOLE PACKAGE
 *
 * `Button` currently exists four times across this repo with four different
 * shapes: `children` vs `label`, `onClick` vs `onPress`, `danger` vs
 * `destructive`, `variant` vs `tone`. Nothing catches that, because nothing
 * asserts the two sides agree. A `satisfies ComponentContract<P>` check in each
 * renderer turns a drift into a compile error.
 *
 * The naming rules, and why each won:
 *
 *   children     not `label`/`title`/`text` — a button can hold an icon
 *   onPress      not `onClick`. There is exactly one platform where the other
 *                name is wrong, and sharing the contract is worth more than
 *                matching DOM convention. ui-web maps onPress → onClick.
 *   tone         not `variant`/`type`/`color`/`kind` — it names intent, and
 *                intent is what dark mode and senior mode re-point
 *   destructive  not `danger`/`error`/`warn`
 *   size         not `small`/`large` booleans, which cannot be exhaustive
 *   loading      not `isLoading`/`busy`/`pending`
 *   testID       ui-web maps it to `data-testid`
 *
 * See docs/guidelines/DESIGN-SYSTEM.md §9.
 */

import type { ReactNode, Ref } from 'react';

/** Visual intent. See DESIGN-SYSTEM.md §10. */
export type Tone = 'primary' | 'secondary' | 'platform' | 'destructive' | 'ghost';

export type Size = 'sm' | 'md' | 'lg';

/**
 * Props every component in the library accepts, on both platforms.
 *
 * `className` is a passthrough for COLOUR AND LAYOUT. Both apps use NativeWind,
 * so both renderers accept it — but a class name may never carry a SIZE, which
 * is a lint error in @marzi/ui-native. A statically-compiled size freezes at
 * the default token scale and silently stops honouring senior mode. See
 * ARCHITECTURE.md §3.3.
 */
export type BaseProps = {
  /** Jest/Playwright hook. ui-web renders it as `data-testid`. */
  testID?: string;
  /**
   * NativeWind / Tailwind passthrough, for colour and layout only. A component
   * must render correctly with this absent, and it must never be the source of
   * a size — see the note above.
   */
  className?: string;
};

/**
 * The conformance check. A renderer exports
 *
 *   export const Button = … satisfies ComponentContract<ButtonProps>
 *
 * and the build fails if its props drift from the contract. The `Ref` is
 * deliberately `unknown`: a DOM node and a native host component have nothing
 * in common, and pinning it would make one platform's type wrong.
 */
export type ComponentContract<P> = (props: P & { ref?: Ref<unknown> }) => unknown;

// ─── Button ──────────────────────────────────────────────────────────────────

export type ButtonProps = BaseProps & {
  children: ReactNode;
  onPress: () => void;
  tone?: Tone;
  size?: Size;
  loading?: boolean;
  disabled?: boolean;
  /**
   * Required when `children` is not readable text — an icon-only button with no
   * accessible name is invisible to a screen reader, and this product's users
   * are the ones most likely to be using one.
   */
  accessibilityLabel?: string;
};

// ─── Card ────────────────────────────────────────────────────────────────────

export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

export type CardProps = BaseProps & {
  children: ReactNode;
  padding?: CardPadding;
  /** Makes the whole card activatable. Adds the button role and press feedback. */
  onPress?: () => void;
};

// ─── StatusChip ──────────────────────────────────────────────────────────────

export type StatusChipProps = BaseProps & {
  /** A DOMAIN status, resolved to a tone by statusToTone(). Never a colour. */
  children: ReactNode;
  tone: StatusTone;
};

/** The six tones a status can map to. See semantic.ts in @marzi/tokens. */
export type StatusTone = 'info' | 'progress' | 'success' | 'warning' | 'danger' | 'neutral';

// ─── EmptyState ──────────────────────────────────────────────────────────────

export type EmptyStateProps = BaseProps & {
  title: string;
  body?: string;
  /** Platform-specific glyph. ui-native takes an Ionicons name; ui-web a node. */
  icon?: unknown;
  action?: { label: string; onPress: () => void };
};

// ─── Skeleton ────────────────────────────────────────────────────────────────

export type SkeletonProps = BaseProps & {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
};
