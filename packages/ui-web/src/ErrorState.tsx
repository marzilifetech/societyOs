import { CircleAlert, CloudOff } from 'lucide-react';

import { STATE_COPY, type ErrorStateProps } from '@marzi/ui-core';

import { Button } from './Button';
import { cn } from './cn';
import { Text } from './Text';

/**
 * A load that failed — said plainly, never as an empty list, with a way to
 * try again. `offline` says the connection is the reason, because "something
 * went wrong" sends a reader looking for a fault that is not there.
 */
export function ErrorState({
  title,
  body,
  onRetry,
  offline = false,
  testID,
  className,
}: ErrorStateProps) {
  const copy = offline ? STATE_COPY.offline : STATE_COPY.error;
  const Icon = offline ? CloudOff : CircleAlert;
  return (
    <div
      data-testid={testID}
      className={cn('flex flex-col items-center gap-3 py-8 text-center text-foreground', className)}
    >
      <Icon aria-hidden="true" className="size-9 text-muted-foreground" />
      <Text variant="title3">{title ?? copy.title}</Text>
      <Text variant="body" tone="muted" className="max-w-prose">
        {body ?? copy.body}
      </Text>
      {onRetry ? <Button onPress={onRetry}>{STATE_COPY.retry}</Button> : null}
    </div>
  );
}
