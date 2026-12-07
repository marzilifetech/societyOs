'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PiggyBank, Plus, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { resolveAsyncState } from '@marzi/ui-core';
import {
  AsyncState,
  Banner,
  Button,
  Card,
  DataTable,
  IconButton,
  PageHeader,
  Select,
  Skeleton,
  Stat,
  StatusChip,
  Tabs,
  Text,
  TextField,
  cn,
  type DataColumn,
} from '@marzi/ui-web';

import { api } from '@/lib/api';
import {
  EMPTY_LINE,
  budgetErrors,
  budgetFormFrom,
  budgetTotals,
  createBudgetPayload,
  hasBudgetErrors,
  updateBudgetPayload,
  utilisationTone,
  yearOptions,
  type BudgetForm,
  type BudgetLine,
} from '@/lib/budget';
import { formatCurrency, formatDate } from '@/lib/datetime';

/** Shaped by SocietyService.shapeBudget. */
type Budget = {
  id: string;
  year: number;
  totalBudget: number;
  totalSpent: number;
  utilisationPct: number;
  breakdown: { name: string; allocated: number; spent?: number }[];
  publishedAt?: string;
};

const CURRENT_YEAR = new Date().getFullYear();
const BUDGET = ['society-budget'];
const HISTORY = ['society-budget-history'];

const FILL = {
  success: 'bg-tone-success-ink',
  warning: 'bg-tone-warning-ink',
  danger: 'bg-tone-danger-ink',
} as const;

function Summary({ form }: { form: BudgetForm }) {
  const t = budgetTotals(form);
  const tone = utilisationTone(t.pct);
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Total budget" value={formatCurrency(t.total)} />
        <Stat label="Allocated" value={formatCurrency(t.allocated)} />
        <Stat label="Spent" value={formatCurrency(t.spent)} />
        <Stat
          label="Remaining"
          value={formatCurrency(t.remaining)}
          hint={t.remaining < 0 ? 'Over budget' : undefined}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <div
          role="meter"
          aria-label="Budget spent"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.min(100, t.pct)}
          aria-valuetext={`${t.pct}% spent`}
          className="h-2 overflow-hidden rounded-pill bg-muted"
        >
          <div
            className={cn('h-full rounded-pill', FILL[tone])}
            style={{ width: `${Math.min(100, Math.max(0, t.pct))}%` }}
          />
        </div>
        <Text variant="caption" tone="muted">
          {t.pct}% spent.{' '}
          {t.unallocated >= 0
            ? `${formatCurrency(t.unallocated)} not yet given to a category.`
            : `Categories are ${formatCurrency(-t.unallocated)} over the total.`}
        </Text>
      </div>
    </div>
  );
}

/** `budget` set: editing it. Unset: publishing one for `year`. */
function BudgetEditor({ year, budget }: { year: number; budget?: Budget }) {
  const qc = useQueryClient();
  const [form, setForm] = useState<BudgetForm>(() =>
    budget ? budgetFormFrom(budget) : { total: '', lines: [{ ...EMPTY_LINE }] },
  );
  const [tried, setTried] = useState(false);
  const errors = budgetErrors(form);
  // A stable key per row, so removing one does not hand its typing to the next.
  const nextId = useRef(form.lines.length);
  const [ids, setIds] = useState(() => form.lines.map((_, i) => i));

  const setLine = (i: number, key: keyof BudgetLine) => (value: string) =>
    setForm((f) => ({
      ...f,
      lines: f.lines.map((l, idx) => (idx === i ? { ...l, [key]: value } : l)),
    }));
  const addLine = () => {
    setForm((f) => ({ ...f, lines: [...f.lines, { ...EMPTY_LINE }] }));
    setIds((list) => [...list, nextId.current++]);
  };
  const removeLine = (i: number) => {
    setForm((f) => ({ ...f, lines: f.lines.filter((_, idx) => idx !== i) }));
    setIds((list) => list.filter((_, idx) => idx !== i));
  };

  const save = useMutation({
    mutationFn: () =>
      budget
        ? api.patch(`/societies/budget/${budget.id}`, updateBudgetPayload(form))
        : api.post('/societies/budget', createBudgetPayload(year, form)),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: BUDGET });
      void qc.invalidateQueries({ queryKey: HISTORY });
      toast.success(
        budget ? 'Budget saved.' : `Budget for ${year} published. Residents can see it in the app.`,
      );
    },
    onError: (err: Error) => toast.error(err.message || 'Not saved. Please try again.'),
  });

  const shown = <T,>(e: T) => (tried ? e : undefined);

  return (
    <div className="flex flex-col gap-5">
      {budget ? <Summary form={form} /> : null}

      <Card padding="md" className="flex flex-col gap-5">
        <TextField
          className="md:max-w-xs"
          label="Total budget (₹)"
          value={form.total}
          onChangeText={(total) => setForm((f) => ({ ...f, total }))}
          placeholder="50,00,000"
          keyboardType="number-pad"
          error={shown(errors.total)}
        />

        <div className="flex flex-col gap-3">
          <Text variant="headline">Categories</Text>
          <ul className="m-0 flex list-none flex-col gap-4 p-0">
            {form.lines.map((line, i) => (
              <li
                key={ids[i]}
                className="grid grid-cols-1 items-start gap-3 md:grid-cols-[2fr_1fr_1fr_auto]"
              >
                <TextField
                  label="Category"
                  value={line.name}
                  onChangeText={setLine(i, 'name')}
                  placeholder="Security"
                  maxLength={80}
                  error={shown(errors.lines[i]?.name)}
                />
                <TextField
                  label="Allocated (₹)"
                  value={line.allocated}
                  onChangeText={setLine(i, 'allocated')}
                  keyboardType="number-pad"
                  error={shown(errors.lines[i]?.allocated)}
                />
                <TextField
                  label="Spent so far (₹)"
                  value={line.spent}
                  onChangeText={setLine(i, 'spent')}
                  keyboardType="number-pad"
                  error={shown(errors.lines[i]?.spent)}
                />
                <div className="md:pt-7">
                  <IconButton
                    icon={<X aria-hidden="true" />}
                    tone="ghost"
                    accessibilityLabel={`Remove ${line.name.trim() || 'this category'}`}
                    disabled={form.lines.length === 1}
                    onPress={() => removeLine(i)}
                  />
                </div>
              </li>
            ))}
          </ul>
          <div>
            <Button tone="ghost" icon={<Plus aria-hidden="true" />} onPress={addLine}>
              Add a category
            </Button>
          </div>
        </div>

        {tried && errors.overall ? <Banner tone="danger" title={errors.overall} /> : null}

        <div className="flex flex-wrap items-center gap-3">
          <Button
            loading={save.isPending}
            onPress={() => {
              setTried(true);
              if (!hasBudgetErrors(errors)) save.mutate();
            }}
          >
            {budget ? 'Save changes' : `Publish the ${year} budget`}
          </Button>
          {budget?.publishedAt ? (
            <Text variant="caption" tone="muted">
              Published {formatDate(budget.publishedAt)}.
            </Text>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

function ThisYear({ published }: { published: number[] }) {
  const [year, setYear] = useState(CURRENT_YEAR);
  const query = useQuery({
    queryKey: [...BUDGET, year],
    queryFn: () => api.get<Budget | null>(`/societies/budget?year=${year}`),
  });

  return (
    <div className="flex flex-col gap-5">
      <Select
        className="md:max-w-xs"
        label="Year"
        value={String(year)}
        onChange={(v) => setYear(Number(v))}
        options={yearOptions(CURRENT_YEAR, published).map((y) => ({
          value: String(y),
          label: String(y),
        }))}
      />
      <AsyncState
        state={resolveAsyncState(query)}
        loading={<Skeleton height={240} />}
        onRetry={() => void query.refetch()}
        empty={{ icon: <PiggyBank aria-hidden="true" />, title: 'No budget' }}
      >
        {query.data ? (
          <BudgetEditor key={query.data.id} year={year} budget={query.data} />
        ) : (
          <div className="flex flex-col gap-4">
            <Banner
              tone="info"
              title={`No budget is published for ${year} yet.`}
              body="Set the total and how it is split. Residents see it in the app once published."
            />
            <BudgetEditor key={`new-${year}`} year={year} />
          </div>
        )}
      </AsyncState>
    </div>
  );
}

function PastYears({ history }: { history: ReturnType<typeof useHistory> }) {
  const rows = history.data ?? [];
  const columns: DataColumn<Budget>[] = [
    { key: 'year', header: 'Year', cell: (b) => b.year },
    {
      key: 'total',
      header: 'Total budget',
      numeric: true,
      cell: (b) => formatCurrency(b.totalBudget),
    },
    { key: 'spent', header: 'Spent', numeric: true, cell: (b) => formatCurrency(b.totalSpent) },
    {
      key: 'used',
      header: 'Used',
      cell: (b) => (
        <StatusChip tone={utilisationTone(b.utilisationPct)}>{`${b.utilisationPct}%`}</StatusChip>
      ),
    },
  ];
  return (
    <AsyncState
      state={resolveAsyncState(history, { isEmpty: () => rows.length === 0 })}
      loading={<Skeleton height={160} />}
      onRetry={() => void history.refetch()}
      empty={{
        icon: <PiggyBank aria-hidden="true" />,
        title: 'No budgets yet',
        body: 'Each year’s budget is listed here once published.',
        compact: true,
      }}
    >
      <DataTable
        caption="Budgets by year"
        density="compact"
        columns={columns}
        rows={rows}
        rowKey={(b) => b.id}
      />
    </AsyncState>
  );
}

function useHistory() {
  return useQuery({
    queryKey: HISTORY,
    queryFn: () => api.get<Budget[]>('/societies/budget/history'),
  });
}

export default function BudgetPage() {
  const history = useHistory();
  const published = (history.data ?? []).map((b) => b.year);

  return (
    <div className="flex flex-col gap-5 p-5 lg:px-8 lg:py-6">
      <PageHeader
        title="Budget"
        description="The society’s budget for the year, by category. Residents see it in the app."
      />
      <Tabs
        accessibilityLabel="Budget"
        items={[
          { value: 'year', label: 'Budget', content: <ThisYear published={published} /> },
          { value: 'past', label: 'Past years', content: <PastYears history={history} /> },
        ]}
      />
    </div>
  );
}
