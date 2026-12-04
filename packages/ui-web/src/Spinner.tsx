import { cn } from './cn';

/**
 * The spinning ring, decorative. A busy control says so itself (Button sets
 * `aria-busy`); a standalone wait uses `Spinner`, which is announced.
 */
export function SpinnerGlyph({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block size-5 animate-spin rounded-full border-2 border-current border-r-transparent',
        className,
      )}
    />
  );
}

export type SpinnerProps = {
  /** What is loading, read to screen readers. */
  label?: string;
  className?: string;
  testID?: string;
};

/**
 * A wait the reader is told about. Prefer a skeleton shaped like the content
 * for anything longer than a moment; a spinner says nothing about what is
 * coming. Under reduced motion the ring stops (tokens.css) and the status is
 * still announced.
 */
export function Spinner({ label = 'Loading', className, testID }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label={label}
      data-testid={testID}
      className={cn('inline-flex text-primary-ink', className)}
    >
      <SpinnerGlyph />
    </span>
  );
}
