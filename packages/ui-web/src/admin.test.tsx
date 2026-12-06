/**
 * The admin console's building blocks: Stat, PageHeader, DataTable,
 * Pagination, Tabs.
 *
 * The rules being pinned: a number is labelled and a trend is said in words,
 * not only shown in red or green; a page has one h1; a table is a real,
 * named table whose sort order is announced and whose numbers line up; a
 * wide table can be scrolled from the keyboard; pages and tabs are reachable
 * and say where you are.
 */

import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './Button';
import { DataTable, type SortState } from './DataTable';
import { PageHeader } from './PageHeader';
import { Pagination } from './Pagination';
import { Stat } from './Stat';
import { Tabs } from './Tabs';

describe('Stat', () => {
  it('pairs a label with its value, as a description list', () => {
    render(<Stat label="Dues collected" value="₹4,52,000" hint="This month" />);
    expect(screen.getByText('Dues collected').tagName).toBe('DT');
    expect(screen.getByText('₹4,52,000').tagName).toBe('DD');
    expect(screen.getByText('₹4,52,000')).toHaveClass('tabular-nums');
  });

  it('says which way a trend went, and colours it by whether that is good', () => {
    render(
      <>
        <Stat
          label="Collected"
          value="92%"
          trend={{ value: '4% vs last month', direction: 'up' }}
        />
        <Stat
          label="Overdue flats"
          value="18"
          trend={{ value: '6 vs last month', direction: 'up', goodDirection: 'down' }}
        />
      </>,
    );
    // The direction is in the words, not only in the arrow or the colour.
    const good = screen.getByText('Up 4% vs last month').closest('dd') as HTMLElement;
    expect(good).toHaveClass('text-tone-success-ink');
    const bad = screen.getByText('Up 6 vs last month').closest('dd') as HTMLElement;
    expect(bad).toHaveClass('text-tone-danger-ink');
  });
});

describe('PageHeader', () => {
  it('is the page’s one h1, with its description and actions', () => {
    render(
      <PageHeader
        title="Residents"
        description="Everyone living in the society."
        actions={<Button>Add resident</Button>}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Residents' })).toBeInTheDocument();
    expect(screen.getByText('Everyone living in the society.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add resident' })).toBeInTheDocument();
  });
});

type Resident = { id: string; name: string; flat: string; dues: number };
const residents: Resident[] = [
  { id: '1', name: 'Asha Rao', flat: 'A-101', dues: 0 },
  { id: '2', name: 'Vikram Shah', flat: 'B-204', dues: 12500 },
];
const columns = [
  { key: 'name', header: 'Name', cell: (r: Resident) => r.name, sortable: true },
  { key: 'flat', header: 'Flat', cell: (r: Resident) => r.flat },
  { key: 'dues', header: 'Dues', cell: (r: Resident) => `₹${r.dues}`, numeric: true },
  {
    key: 'actions',
    header: 'Actions',
    hideHeader: true,
    cell: (r: Resident) => <Button size="sm">{`Message ${r.name}`}</Button>,
  },
];

describe('DataTable', () => {
  it('is a real table, named by its caption, with column headers', () => {
    render(
      <DataTable caption="Residents" columns={columns} rows={residents} rowKey={(r) => r.id} />,
    );
    const table = screen.getByRole('table', { name: 'Residents' });
    const headers = within(table).getAllByRole('columnheader');
    expect(headers.map((h) => h.textContent)).toEqual(['Name', 'Flat', 'Dues', 'Actions']);
    expect(within(table).getByRole('cell', { name: 'Vikram Shah' })).toBeInTheDocument();
  });

  it('keeps its visually hidden text inside its own scroll box', () => {
    // A hidden header or label is `sr-only`: position absolute. With no
    // positioned ancestor its containing block is the viewport, so in a table
    // wider than a phone it escaped the scroll box and widened the whole page
    // (937px on a 390px screen). jsdom has no layout; the class is the fix.
    render(
      <DataTable caption="Residents" columns={columns} rows={residents} rowKey={(r) => r.id} />,
    );
    expect(screen.getByRole('region', { name: 'Residents' })).toHaveClass(
      'relative',
      'overflow-x-auto',
    );
  });

  it('lines numbers up: right-aligned, equal-width digits', () => {
    render(
      <DataTable caption="Residents" columns={columns} rows={residents} rowKey={(r) => r.id} />,
    );
    expect(screen.getByRole('cell', { name: '₹12500' })).toHaveClass('text-right', 'tabular-nums');
    expect(screen.getByRole('columnheader', { name: 'Dues' })).toHaveClass('text-right');
  });

  it('announces its sort order and sorts from the header', async () => {
    function Sorted() {
      const [sort, setSort] = useState<SortState | undefined>(undefined);
      return (
        <DataTable
          caption="Residents"
          columns={columns}
          rows={residents}
          rowKey={(r) => r.id}
          sort={sort}
          onSortChange={setSort}
        />
      );
    }
    render(<Sorted />);
    const header = screen.getByRole('columnheader', { name: 'Name' });
    expect(header).not.toHaveAttribute('aria-sort');
    await userEvent.click(within(header).getByRole('button', { name: 'Name' }));
    expect(header).toHaveAttribute('aria-sort', 'ascending');
    await userEvent.click(within(header).getByRole('button', { name: 'Name' }));
    expect(header).toHaveAttribute('aria-sort', 'descending');
  });

  it('says so when there are no rows, across the whole table', () => {
    render(
      <DataTable
        caption="Residents"
        columns={columns}
        rows={[]}
        rowKey={(r) => r.id}
        empty={<p>No residents match these filters.</p>}
      />,
    );
    const cell = screen.getByText('No residents match these filters.').closest('td');
    expect(cell).toHaveAttribute('colspan', String(columns.length));
  });

  it('can be scrolled sideways from the keyboard when it is wider than the screen', () => {
    render(
      <DataTable caption="Residents" columns={columns} rows={residents} rowKey={(r) => r.id} />,
    );
    const region = screen.getByRole('region', { name: 'Residents' });
    expect(region).toHaveAttribute('tabindex', '0');
    expect(region).toHaveClass('overflow-x-auto');
  });
});

describe('Pagination', () => {
  it('says where you are, and cannot go before the first page', async () => {
    const onPageChange = vi.fn();
    render(<Pagination page={1} pageCount={3} onPageChange={onPageChange} />);
    const nav = screen.getByRole('navigation', { name: 'Pages' });
    expect(within(nav).getByText('Page 1 of 3')).toBeInTheDocument();
    expect(within(nav).getByRole('button', { name: 'Previous page' })).toBeDisabled();
    await userEvent.click(within(nav).getByRole('button', { name: 'Next page' }));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });

  it('cannot go past the last page', () => {
    render(<Pagination page={3} pageCount={3} onPageChange={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  });
});

describe('Tabs', () => {
  const items = [
    { value: 'details', label: 'Details', content: <p>Flat details</p> },
    { value: 'members', label: 'Members', content: <p>Family members</p> },
  ] as const;

  it('is a named tab list; choosing a tab shows its panel', async () => {
    render(<Tabs accessibilityLabel="Flat" items={[...items]} defaultValue="details" />);
    expect(screen.getByRole('tablist', { name: 'Flat' })).toBeInTheDocument();
    expect(screen.getByRole('tabpanel', { name: 'Details' })).toHaveTextContent('Flat details');
    await userEvent.click(screen.getByRole('tab', { name: 'Members' }));
    expect(screen.getByRole('tab', { name: 'Members' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel', { name: 'Members' })).toHaveTextContent('Family members');
  });

  it('moves between tabs with the arrow keys', async () => {
    const onChange = vi.fn();
    render(
      <Tabs
        accessibilityLabel="Flat"
        items={[...items]}
        defaultValue="details"
        onChange={onChange}
      />,
    );
    await userEvent.click(screen.getByRole('tab', { name: 'Details' }));
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Members' })).toHaveFocus();
    expect(onChange).toHaveBeenLastCalledWith('members');
  });
});
