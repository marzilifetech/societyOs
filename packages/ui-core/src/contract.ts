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

import type { AsyncState } from './async-state';

/**
 * Visual intent. See DESIGN-SYSTEM.md §10.
 *   outline  bordered, transparent — the secondary action next to a primary
 *   inverse  for a maroon band: light fill, maroon label (the website's
 *            ivory-on-maroon pill)
 */
export type Tone =
  | 'primary'
  | 'secondary'
  | 'outline'
  | 'inverse'
  | 'platform'
  | 'destructive'
  | 'ghost';

/** `compact` is for admin data tables only; everything else is comfortable. */
export type Density = 'comfortable' | 'compact';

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
 * deliberately `Ref<never>`: a DOM node and a native host component have
 * nothing in common, so the contract makes no claim about the instance and
 * each renderer types its own (`Ref<HTMLButtonElement>`). `Ref<unknown>`
 * looked equivalent and was not: a `RefObject<unknown>` is not assignable to
 * a `RefObject<HTMLButtonElement>`, so no renderer taking a ref could conform.
 */
export type ComponentContract<P> = (props: P & { ref?: Ref<never> }) => unknown;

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
  /** elevated: white + shadow (default). flat: border only. tinted: a status tone's surface. */
  variant?: 'elevated' | 'flat' | 'tinted';
  tint?: StatusTone;
  /** Makes the whole card activatable. Adds the button role and press feedback. */
  onPress?: () => void;
  /** Required with onPress when the card's text does not say what it does. */
  accessibilityLabel?: string;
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

// ─── Text ────────────────────────────────────────────────────────────────────

/** Text roles from @marzi/tokens textRoles. A screen names a role, never a size. */
export type TextVariant =
  | 'display'
  | 'title1'
  | 'title2'
  | 'title3'
  | 'headline'
  | 'body'
  | 'bodyStrong'
  | 'label'
  | 'caption'
  | 'overline'
  | 'numeric';

export type TextTone =
  | 'default'
  | 'muted'
  | 'primary'
  | 'emphasis'
  | 'inverse'
  | 'link'
  | 'destructive'
  | 'success';

export type TextProps = BaseProps & {
  children: ReactNode;
  variant?: TextVariant;
  tone?: TextTone;
  /** Truncate after N lines; the full text stays in the accessible name. */
  numberOfLines?: number;
};

export type HeadingProps = BaseProps & {
  children: ReactNode;
  level: 1 | 2 | 3;
  /** The website's maroon underline accent under a section heading. */
  underline?: boolean;
};

// ─── Actions ─────────────────────────────────────────────────────────────────

export type IconButtonProps = BaseProps & {
  /** Platform glyph: an Ionicons name on native, a node on web. */
  icon: unknown;
  onPress: () => void;
  /** Required: an icon alone has no accessible name. */
  accessibilityLabel: string;
  tone?: Tone;
  size?: Size;
  disabled?: boolean;
};

export type TextLinkProps = BaseProps & {
  children: ReactNode;
  onPress: () => void;
  /** The website's "Explore →" chevron. */
  chevron?: boolean;
};

// ─── Surfaces and layout ─────────────────────────────────────────────────────

export type MediaCardProps = BaseProps & {
  /** Image source: a URI on native, a src string on web. */
  image: unknown;
  /** Describes the image for a screen reader; '' when purely decorative. */
  imageAlt: string;
  title: string;
  /** The maroon bold line under the title. */
  tagline?: string;
  body?: string;
  /** A maroon pill over the photo, e.g. "This Saturday". */
  badge?: string;
  actionLabel?: string;
  onPress?: () => void;
};

export type SectionSurface = 'canvas' | 'band' | 'band-subtle' | 'primary' | 'emphasis';

export type SectionProps = BaseProps & {
  children: ReactNode;
  surface?: SectionSurface;
  title?: string;
  action?: { label: string; onPress: () => void };
};

export type HeroProps = BaseProps & {
  title: string;
  subtitle?: string;
  icon?: unknown;
  step?: { current: number; total: number };
  onBack?: () => void;
  /** Collapses to the title while the keyboard is open. */
  compact?: boolean;
  surface?: 'gradient' | 'band' | 'primary';
};

export type ScreenHeaderProps = BaseProps & {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  actions?: ReactNode;
  variant?: 'large' | 'compact' | 'onBand';
};

export type ListRowProps = BaseProps & {
  title: string;
  subtitle?: string;
  meta?: string;
  leading?: ReactNode;
  trailing?: 'chevron' | ReactNode;
  onPress?: () => void;
  disabled?: boolean;
};

export type BadgeProps = BaseProps & {
  children: ReactNode;
  tone?: StatusTone | 'primary';
  /** Over a photo: solid maroon pill, as on the website. */
  onMedia?: boolean;
};

export type SegmentedOption<T extends string> = { value: T; label: string };

export type SegmentedControlProps<T extends string> = BaseProps & {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /** What the group chooses, e.g. "Period". */
  accessibilityLabel: string;
};

// ─── Forms ───────────────────────────────────────────────────────────────────

export type TextFieldProps = BaseProps & {
  /** Always visible above the field. A placeholder is not a label. */
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  onFocus?: () => void;
  onBlur?: () => void;
  hint?: string;
  /** Shown under the field, announced, and the field's border turns destructive. */
  error?: string;
  /** e.g. "+91" before a phone number. */
  prefix?: string;
  placeholder?: string;
  keyboardType?: 'default' | 'number-pad' | 'phone-pad' | 'email-address';
  secureTextEntry?: boolean;
  autoComplete?: string;
  maxLength?: number;
  disabled?: boolean;
};

// ─── States and feedback ─────────────────────────────────────────────────────

export type ErrorStateProps = BaseProps & {
  title?: string;
  body?: string;
  onRetry?: () => void;
  /** Offline wording and icon instead of the generic failure. */
  offline?: boolean;
};

export type AsyncStateProps = BaseProps & {
  /** From resolveAsyncState(). */
  state: AsyncState;
  children: ReactNode;
  /** A skeleton shaped like the content; a spinner is the fallback. */
  loading?: ReactNode;
  empty: EmptyStateProps;
  onRetry?: () => void;
};

export type BannerProps = BaseProps & {
  tone: StatusTone;
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void };
  onDismiss?: () => void;
};

/**
 * The strip above every screen while the phone is offline. The app decides
 * when it shows (NetInfo `isConnected === false`; unknown counts as online),
 * so this has no state of its own.
 */
export type OfflineBannerProps = BaseProps;

export type ConfirmDialogProps = BaseProps & {
  visible: boolean;
  title: string;
  body?: string;
  confirmLabel: string;
  cancelLabel?: string;
  /** The confirm button turns destructive; use for anything irreversible. */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

// ─── Choices ─────────────────────────────────────────────────────────────────

export type ChipGroupProps<T extends string> = BaseProps & {
  options: SegmentedOption<T>[];
  /** Selected values; single-select passes one. */
  value: T[];
  onChange: (value: T[]) => void;
  multiple?: boolean;
  accessibilityLabel: string;
};

/**
 * One choice from a list. Each renderer uses its platform's own picker — the
 * phone's wheel or sheet, the browser's dropdown — which a 50+ reader has met
 * before and which works with their accessibility settings.
 */
export type SelectProps<T extends string> = BaseProps & {
  /** Always visible above the control. */
  label: string;
  /** `null` until something is chosen; the placeholder shows instead. */
  value: T | null;
  onChange: (value: T) => void;
  options: SegmentedOption<T>[];
  placeholder?: string;
  hint?: string;
  /** Shown under the control, announced, and its edge turns destructive. */
  error?: string;
  disabled?: boolean;
};

/** A yes/no that is part of a form (agree to terms); SwitchRow is for settings that apply at once. */
export type CheckboxProps = BaseProps & {
  /** Visible, and the checkbox's accessible name. */
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
};

export type SwitchRowProps = BaseProps & {
  /** Visible, and the switch's accessible name. */
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
};

export type OtpFieldProps = BaseProps & {
  value: string;
  onChange: (digits: string) => void;
  length: number;
  /** The last code was wrong: boxes turn destructive and the next box is ringed. */
  error?: boolean;
  disabled?: boolean;
};

// ─── Overlays ────────────────────────────────────────────────────────────────

export type BottomSheetProps = BaseProps & {
  visible: boolean;
  title: string;
  children: ReactNode;
  /** Always offered as a visible button, not only a swipe or a tap outside. */
  onClose: () => void;
  closeLabel?: string;
};

export type ToastOptions = {
  message: string;
  tone?: StatusTone;
  /** At least 4 s; longer messages stay longer. */
  durationMs?: number;
  action?: { label: string; onPress: () => void };
};

// ─── App shell ───────────────────────────────────────────────────────────────

/** Mirrors the backend's `AppUpdateLevel` — keep them in step. */
export type AppUpdateLevel = 'none' | 'flexible' | 'immediate';

export type AppUpdatePolicy = {
  level: AppUpdateLevel;
  updateUrl: string;
  updateMessage: string | null;
};

export type AppUpdateGateProps = {
  /** null while unknown: the app shows, never a blocker. */
  policy: AppUpdatePolicy | null;
  /** In the default copy and the update button's name ("Update Marzi now"). */
  appName: string;
  children: ReactNode;
};

export type ErrorBoundaryProps = {
  children: ReactNode;
  /** Each caught error, once (send it to Sentry). A throw here is contained. */
  onError?: (error: Error, componentStack: string | undefined) => void;
  /** Offers "Report this problem" when given. */
  onReport?: (error: Error) => void;
};

export type BootScreenProps = BaseProps & {
  /**
   * Must equal the native splash colour (app config `splash.backgroundColor`),
   * or launch visibly jumps. Defaults to the brand primary.
   */
  background?: string;
  /** The splash logo, drawn exactly where the native splash draws it. */
  logo?: ReactNode;
  /** After the first frame: hand over from the native splash here. */
  onShown?: () => void;
};

// ─── NotificationSelfTest ────────────────────────────────────────────────────

/** One phone's line in a notification test. Every string arrives as final copy. */
export type SelfTestPhoneView = {
  key: string;
  /** "This phone", "Your iPhone", … */
  label: string;
  /** "Sent" / "Not sent" — words beside the tone, so colour is never the only signal. */
  status: string;
  tone: StatusTone;
  /** What to do, in plain words. Absent when it was sent. Never truncated. */
  advice?: string;
  /** The provider's code, shown small, for support to quote. */
  code?: string;
};

/**
 * "Test my notifications": one button, then the outcome and each phone's
 * answer. It holds no copy of its own — @societyos/mobile-core's
 * describeSelfTest() writes all of it.
 */
export type NotificationSelfTestProps = BaseProps & {
  runLabel: string;
  onRun: () => void;
  /** The button is busy, and says so, while the test runs. */
  running: boolean;
  /** Null before the first run. */
  outcome: Pick<BannerProps, 'tone' | 'title' | 'body' | 'action'> | null;
  phones: SelfTestPhoneView[];
};
