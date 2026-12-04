import { cn } from './cn';

/**
 * Under a field: the error — in a polite live region that is ALWAYS in the
 * page, so an error that appears is read out — or, when there is none, the
 * hint. Native shows them the same way.
 */
export function FieldMessage({
  errorId,
  hintId,
  error,
  hint,
  testID,
}: {
  errorId: string;
  hintId: string;
  error?: string;
  hint?: string;
  testID?: string;
}) {
  return (
    <>
      <p
        id={errorId}
        aria-live="polite"
        data-testid={testID ? `${testID}-error` : undefined}
        className={cn('text-caption text-tone-danger-ink', error && 'mt-1.5')}
      >
        {error ?? ''}
      </p>
      {!error && hint ? (
        <p id={hintId} className="mt-1.5 text-caption text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </>
  );
}

/** The ids a field's control is described by: prefix, then error or hint. */
export function describedBy(parts: Array<string | false | undefined>): string | undefined {
  return parts.filter(Boolean).join(' ') || undefined;
}

/** The control's edge: border-strong (3:1), the ring on focus, destructive on error. */
export function fieldEdge(error: string | undefined): string {
  return error ? 'border-2 border-tone-danger-ink' : 'border border-input';
}
