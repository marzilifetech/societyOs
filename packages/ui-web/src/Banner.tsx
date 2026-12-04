import {
  Circle,
  CircleAlert,
  CircleCheck,
  Clock,
  Info,
  TriangleAlert,
  X,
  type LucideIcon,
} from 'lucide-react';

import {
  STATE_COPY,
  type BannerProps as ContractBannerProps,
  type StatusTone,
} from '@marzi/ui-core';

import { cn } from './cn';
import { IconButton } from './IconButton';
import { Text } from './Text';
import { TextLink } from './TextLink';

/** An icon per tone, so colour is never the only signal. */
const ICON: Record<StatusTone, LucideIcon> = {
  info: Info,
  progress: Clock,
  success: CircleCheck,
  warning: TriangleAlert,
  danger: CircleAlert,
  neutral: Circle,
};

const TONE: Record<StatusTone, string> = {
  info: 'bg-tone-info text-tone-info-ink border-tone-info-border',
  progress: 'bg-tone-progress text-tone-progress-ink border-tone-progress-border',
  success: 'bg-tone-success text-tone-success-ink border-tone-success-border',
  warning: 'bg-tone-warning text-tone-warning-ink border-tone-warning-border',
  danger: 'bg-tone-danger text-tone-danger-ink border-tone-danger-border',
  neutral: 'bg-tone-neutral text-tone-neutral-ink border-tone-neutral-border',
};

export type BannerProps = ContractBannerProps & {
  /**
   * Announce it when it appears (default). Off only where something else
   * already announces the same words — AsyncState's status region.
   */
  announce?: boolean;
};

/**
 * A message across a screen or section: the tone's surface and ink, an icon,
 * an optional action and a named dismiss. Announced politely; danger
 * interrupts, because it is the one tone a reader must not miss.
 */
export function Banner({
  tone,
  title,
  body,
  action,
  onDismiss,
  announce = true,
  testID,
  className,
}: BannerProps) {
  const Icon = ICON[tone];
  let role: 'alert' | 'status' | undefined;
  if (announce) role = tone === 'danger' ? 'alert' : 'status';

  return (
    <div
      role={role}
      data-testid={testID}
      className={cn('flex items-start gap-3 rounded-card border p-4', TONE[tone], className)}
    >
      <Icon aria-hidden="true" className="mt-0.5 size-6 shrink-0" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Text variant="bodyStrong">{title}</Text>
        {body ? <Text variant="caption">{body}</Text> : null}
        {action ? (
          // The tone's ink, underlined: link maroon is not contrast-checked on tone surfaces.
          <TextLink
            onPress={action.onPress}
            className="w-fit text-current underline hover:text-current"
          >
            {action.label}
          </TextLink>
        ) : null}
      </div>
      {onDismiss ? (
        <IconButton
          icon={<X />}
          size="sm"
          accessibilityLabel={STATE_COPY.dismiss}
          onPress={onDismiss}
          className="-m-2 text-current hover:bg-foreground/5"
        />
      ) : null}
    </div>
  );
}
