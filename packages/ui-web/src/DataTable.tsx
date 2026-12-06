'use client';

import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import type { ReactNode } from 'react';

import type { Density } from '@marzi/ui-core';

import { cn } from './cn';

export type DataColumn<Row> = {
  key: string;
  header: string;
  cell: (row: Row) => ReactNode;
  /** Amounts and counts: right-aligned, equal-width digits, so they line up. */
  numeric?: boolean;
  sortable?: boolean;
  /** Hide the header TEXT (an actions column); screen readers still get it. */
  hideHeader?: boolean;
};

export type SortState = { key: string; direction: 'ascending' | 'descending' };

export type DataTableProps<Row> = {
  /** Names the table and its scroll region for screen readers. */
  caption: string;
  columns: DataColumn<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  sort?: SortState;
  onSortChange?: (sort: SortState) => void;
  /** `compact` is for dense admin lists; everything else is comfortable. */
  density?: Density;
  /** Shown across the whole table when there are no rows. */
  empty?: ReactNode;
  testID?: string;
  className?: string;
};

const CELL: Record<Density, string> = {
  comfortable: 'px-4 py-4',
  compact: 'px-4 py-2.5',
};

function nextSort(key: string, sort: SortState | undefined): SortState {
  const ascendingNow = sort?.key === key && sort.direction === 'ascending';
  return { key, direction: ascendingNow ? 'descending' : 'ascending' };
}

function SortIcon({ direction }: { direction?: SortState['direction'] }) {
  if (direction === 'ascending') return <ArrowUp aria-hidden="true" className="size-4" />;
  if (direction === 'descending') return <ArrowDown aria-hidden="true" className="size-4" />;
  return <ArrowUpDown aria-hidden="true" className="size-4 text-muted-foreground" />;
}

/**
 * A real table: caption, column headers, cells. Sorting is announced on the
 * header (`aria-sort`) and changed from a button in it. A table wider than
 * the screen scrolls sideways inside a region that keyboard users can focus
 * and scroll. A row never acts as a button; put a link or a Button in a cell.
 */
export function DataTable<Row>({
  caption,
  columns,
  rows,
  rowKey,
  sort,
  onSortChange,
  density = 'comfortable',
  empty,
  testID,
  className,
}: DataTableProps<Row>) {
  return (
    <div
      role="region"
      aria-label={caption}
      // Focusable so the keyboard can scroll a table wider than the screen.
      tabIndex={0}
      data-testid={testID}
      className={cn(
        // `relative`: sr-only text inside is positioned against this box, not the page.
        'relative overflow-x-auto rounded-card border border-card-border bg-card text-card-foreground shadow-card',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">{caption}</caption>
        <thead className="bg-band-subtle">
          <tr>
            {columns.map((c) => {
              const direction = sort?.key === c.key ? sort.direction : undefined;
              let content: ReactNode = c.header;
              if (c.sortable && onSortChange) {
                content = (
                  <button
                    type="button"
                    onClick={() => onSortChange(nextSort(c.key, sort))}
                    className={cn(
                      'inline-flex min-h-12 items-center gap-1.5 rounded-control font-semibold',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      c.numeric && 'flex-row-reverse',
                    )}
                  >
                    {c.header}
                    <SortIcon direction={direction} />
                  </button>
                );
              } else if (c.hideHeader) {
                content = <span className="sr-only">{c.header}</span>;
              }
              return (
                <th
                  key={c.key}
                  scope="col"
                  aria-sort={direction}
                  className={cn(
                    'px-4 text-caption font-semibold text-muted-foreground',
                    c.sortable && onSortChange ? 'py-0' : 'py-3',
                    c.numeric && 'text-right',
                  )}
                >
                  {content}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr className="border-t border-border">
              <td colSpan={columns.length} className="px-4 py-8">
                {empty}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={rowKey(row)} className="border-t border-border">
                {columns.map((c) => (
                  <td
                    key={c.key}
                    className={cn(
                      CELL[density],
                      'text-body',
                      c.numeric && 'text-right tabular-nums',
                    )}
                  >
                    {c.cell(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
