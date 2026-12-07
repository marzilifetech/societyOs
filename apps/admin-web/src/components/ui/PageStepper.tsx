'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';

import { Button, Text } from '@marzi/ui-web';

import { hasNextPage } from '@/lib/paging';

/**
 * Previous and next for a list whose page count is unknown (see
 * lib/paging). ui-web's Pagination needs the count, so this says only where
 * you are. Hidden when everything fits on one page.
 */
export function PageStepper({
  page,
  rowsOnPage,
  pageSize,
  onPageChange,
}: {
  /** 1-based. */
  page: number;
  rowsOnPage: number;
  pageSize: number;
  onPageChange: (page: number) => void;
}) {
  const more = hasNextPage(rowsOnPage, pageSize);
  if (page <= 1 && !more) return null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-4">
      <Button
        tone="outline"
        icon={<ChevronLeft />}
        disabled={page <= 1}
        onPress={() => onPageChange(page - 1)}
      >
        Previous
      </Button>
      <Text tone="muted" aria-live="polite">
        Page {page}
      </Text>
      <Button
        tone="outline"
        icon={<ChevronRight />}
        disabled={!more}
        onPress={() => onPageChange(page + 1)}
      >
        Next
      </Button>
    </nav>
  );
}
