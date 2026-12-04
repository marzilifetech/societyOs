'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

import { Button } from './Button';
import { cn } from './cn';

export type PaginationProps = {
  /** 1-based. */
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  accessibilityLabel?: string;
  testID?: string;
  className?: string;
};

/**
 * Previous and next, with where you are said in words ("Page 2 of 9") and
 * announced when it changes. Numbered page buttons are deliberately absent:
 * small targets in a row are the hardest thing on the page to hit.
 */
export function Pagination({
  page,
  pageCount,
  onPageChange,
  accessibilityLabel = 'Pages',
  testID,
  className,
}: PaginationProps) {
  return (
    <nav
      aria-label={accessibilityLabel}
      data-testid={testID}
      className={cn('flex items-center justify-between gap-4', className)}
    >
      <Button
        tone="outline"
        size="sm"
        icon={<ChevronLeft />}
        disabled={page <= 1}
        onPress={() => onPageChange(page - 1)}
        accessibilityLabel="Previous page"
      >
        Previous
      </Button>
      <p aria-live="polite" className="text-body text-foreground">
        {`Page ${page} of ${Math.max(pageCount, 1)}`}
      </p>
      <Button
        tone="outline"
        size="sm"
        icon={<ChevronRight />}
        iconPosition="trailing"
        disabled={page >= pageCount}
        onPress={() => onPageChange(page + 1)}
        accessibilityLabel="Next page"
      >
        Next
      </Button>
    </nav>
  );
}
