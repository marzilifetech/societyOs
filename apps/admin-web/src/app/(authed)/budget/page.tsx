'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { PiggyBank, Plus, X } from 'lucide-react';
import { useState, useId } from 'react';
import { toast } from 'sonner';

import { ErrorState } from '@/components/ui/ErrorState';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';

type BreakdownItem = {
  name: string;
  category?: string;
  allocated: number;
  spent?: number;
  remaining?: number;
  utilisationPct?: number;
};

/**
 * Shaped by SocietyService.shapeBudget.
 *
 * The screen used to POST `{ year, totalBudget, breakdown }` at a DTO that
 * required `{ year, month, totalIncome, lineItems }` — and the global
 * ValidationPipe runs with `forbidNonWhitelisted: true`, so publishing was
 * impossible. GET also returned a `{ budget }` wrapper the page never unwrapped,
 * so every total rendered as `undefined`.
 */
type Budget = {
  id: string;
  year: number;
  month: number | null;
  isAnnual: boolean;
  totalBudget: number;
  totalAllocated: number;
  totalSpent: number;
  remaining: number;
  unallocated: number;
  utilisationPct: number;
  breakdown: BreakdownItem[];
  publishedAt?: string;
};

const CURRENT_YEAR = new Date().getFullYear();

function StatCard({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <p className="mb-1 text-xs font-medium text-gray-500">{label}</p>
      <p className={cn('text-2xl font-bold', color)}>{value}</p>
    </div>
  );
}

function PublishForm({ onPublished }: { onPublished: () => void }) {
  // Ties each label to its field, so a screen reader names it.
  const fieldId = useId();
  const [year, setYear] = useState(CURRENT_YEAR);
  const [totalBudget, setTotalBudget] = useState('');
  const [categories, setCategories] = useState<BreakdownItem[]>([{ name: '', allocated: 0 }]);
  const qc = useQueryClient();

  const publishMutation = useMutation({
    mutationFn: (body: { year: number; totalBudget: number; breakdown: BreakdownItem[] }) =>
      api.post('/societies/budget', body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['society-budget'] });
      toast.success('Budget published');
      onPublished();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const addCategory = () => setCategories((prev) => [...prev, { name: '', allocated: 0 }]);
  const removeCategory = (i: number) => setCategories((prev) => prev.filter((_, idx) => idx !== i));
  const updateCategory = (i: number, field: keyof BreakdownItem, value: string | number) => {
    setCategories((prev) => prev.map((c, idx) => (idx === i ? { ...c, [field]: value } : c)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(totalBudget);
    if (!Number.isFinite(total) || total <= 0) {
      toast.error('Enter a total budget amount.');
      return;
    }
    const validCats = categories
      .filter((c) => c.name.trim())
      .map((c) => ({
        name: c.name.trim(),
        allocated: Number(c.allocated) || 0,
        spent: Number(c.spent) || 0,
      }));
    const allocated = validCats.reduce((sum, c) => sum + c.allocated, 0);
    if (allocated > total) {
      // Caught server-side too; surfacing it here saves a round trip and
      // explains the number rather than showing a bare 400.
      toast.error(
        `Categories allocate ₹${allocated.toLocaleString('en-IN')}, more than the ₹${total.toLocaleString('en-IN')} total.`,
      );
      return;
    }
    publishMutation.mutate({ year, totalBudget: total, breakdown: validCats });
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="max-w-2xl rounded-2xl border border-gray-200 bg-white p-6 shadow-sm"
    >
      <h2 className="mb-4 text-lg font-semibold text-gray-900">Publish Budget</h2>
      <div className="mb-6 grid grid-cols-2 gap-4">
        <div>
          <label
            htmlFor={`${fieldId}-year`}
            className="mb-1 block text-xs font-medium text-gray-700"
          >
            Year
          </label>
          <input
            id={`${fieldId}-year`}
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
            required
          />
        </div>
        <div>
          <label
            htmlFor={`${fieldId}-total-budget`}
            className="mb-1 block text-xs font-medium text-gray-700"
          >
            Total Budget (₹)
          </label>
          <input
            id={`${fieldId}-total-budget`}
            type="number"
            value={totalBudget}
            onChange={(e) => setTotalBudget(e.target.value)}
            placeholder="e.g. 5000000"
            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
            required
          />
        </div>
      </div>

      <div className="mb-4">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-medium text-gray-700">Breakdown</p>
          <button
            type="button"
            onClick={addCategory}
            className="inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700"
          >
            <Plus className="h-4 w-4" /> Add Category
          </button>
        </div>
        <div className="space-y-2">
          {categories.map((cat, i) => (
            <div key={i} className="flex items-center gap-2">
              <input
                type="text"
                value={cat.name}
                onChange={(e) => updateCategory(i, 'name', e.target.value)}
                placeholder="Category name"
                className="flex-1 rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
              />
              <input
                type="number"
                value={cat.allocated || ''}
                onChange={(e) => updateCategory(i, 'allocated', Number(e.target.value))}
                placeholder="Amount (₹)"
                className="w-36 rounded-lg border border-gray-200 px-3 py-2 text-sm outline-none focus:border-primary-400"
              />
              {categories.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeCategory(i)}
                  className="p-1 text-gray-400 hover:text-red-500"
                  aria-label="Remove category"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>

      <button
        type="submit"
        disabled={publishMutation.isPending}
        className="rounded-xl bg-primary-500 px-5 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-600 disabled:opacity-60"
      >
        {publishMutation.isPending ? 'Publishing…' : 'Publish Budget'}
      </button>
    </form>
  );
}

function BudgetDetail({ budget }: { budget: Budget }) {
  const qc = useQueryClient();
  const [rows, setRows] = useState<BreakdownItem[]>(budget.breakdown ?? []);

  const saveMutation = useMutation({
    mutationFn: (breakdown: BreakdownItem[]) =>
      api.patch(`/societies/budget/${budget.id}`, { breakdown }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['society-budget'] });
      toast.success('Budget updated');
    },
    onError: (err: Error) => toast.error(err.message),
  });

  // Recomputed from the edited rows so the header updates as the operator types,
  // falling back to the server's rollup before any edit.
  const totalSpent = rows.length
    ? rows.reduce((s, r) => s + (Number(r.spent) || 0), 0)
    : (budget.totalSpent ?? 0);
  const totalAllocated = rows.length
    ? rows.reduce((s, r) => s + (Number(r.allocated) || 0), 0)
    : (budget.totalAllocated ?? 0);
  const remaining = (budget.totalBudget ?? 0) - totalSpent;
  const unallocated = (budget.totalBudget ?? 0) - totalAllocated;
  const utilisation =
    budget.totalBudget > 0 ? Math.round((totalSpent / budget.totalBudget) * 1000) / 10 : 0;

  const fmt = (n: number | null | undefined) =>
    new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(Number.isFinite(Number(n)) ? Number(n) : 0);

  return (
    <div>
      {/* The page previously showed only a Total that rendered as undefined.
          Allocation and utilisation are what make a published budget legible. */}
      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total Budget" value={fmt(budget.totalBudget)} color="text-gray-900" />
        <StatCard label="Allocated" value={fmt(totalAllocated)} color="text-blue-600" />
        <StatCard label="Spent" value={fmt(totalSpent)} color="text-amber-600" />
        <StatCard
          label="Remaining"
          value={fmt(remaining)}
          color={remaining >= 0 ? 'text-green-600' : 'text-red-600'}
        />
      </div>

      <div className="mb-6 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
        <div className="mb-2 flex items-center justify-between text-sm">
          <span className="font-medium text-gray-600">Utilisation</span>
          <span className="font-semibold text-gray-900">{utilisation}%</span>
        </div>
        <div className="h-2 w-full overflow-hidden rounded-full bg-gray-100">
          <div
            className={cn(
              'h-2 rounded-full transition-all',
              utilisation > 100 ? 'bg-red-500' : utilisation > 85 ? 'bg-amber-500' : 'bg-green-500',
            )}
            style={{ width: `${Math.min(100, Math.max(0, utilisation))}%` }}
          />
        </div>
        <p className="mt-2 text-xs text-gray-400">
          {unallocated >= 0
            ? `${fmt(unallocated)} not yet allocated to a category.`
            : `Over-allocated by ${fmt(Math.abs(unallocated))}.`}
          {budget.publishedAt
            ? ` Published ${new Date(budget.publishedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}.`
            : ''}
        </p>
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <h2 className="text-sm font-semibold text-gray-900">Breakdown</h2>
          <button
            onClick={() => saveMutation.mutate(rows)}
            disabled={saveMutation.isPending}
            className="rounded-lg bg-primary-500 px-4 py-1.5 text-xs text-white transition-colors hover:bg-primary-600 disabled:opacity-60"
          >
            {saveMutation.isPending ? 'Saving…' : 'Save'}
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-50">
                <th className="px-5 py-3 text-left text-xs font-medium text-gray-500">Category</th>
                <th className="px-5 py-3 text-right text-xs font-medium text-gray-500">
                  Allocated (₹)
                </th>
                <th className="px-5 py-3 text-right text-xs font-medium text-gray-500">
                  Spent (₹)
                </th>
                <th className="px-5 py-3 text-right text-xs font-medium text-gray-500">
                  Remaining
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => {
                const spent = row.spent ?? 0;
                const rem = row.allocated - spent;
                return (
                  <tr key={i} className="border-b border-gray-50 last:border-0">
                    <td className="px-5 py-3">
                      <input
                        value={row.name}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r, idx) => (idx === i ? { ...r, name: e.target.value } : r)),
                          )
                        }
                        className="w-40 rounded-lg border border-gray-200 px-2 py-1 text-xs outline-none focus:border-primary-400"
                      />
                    </td>
                    <td className="px-5 py-3 text-right">
                      <input
                        type="number"
                        value={row.allocated}
                        onChange={(e) =>
                          setRows((prev) =>
                            prev.map((r, idx) =>
                              idx === i ? { ...r, allocated: Number(e.target.value) } : r,
                            ),
                          )
                        }
                        className="w-28 rounded-lg border border-gray-200 px-2 py-1 text-right text-xs outline-none focus:border-primary-400"
                      />
                    </td>
                    <td className="px-5 py-3 text-right text-gray-600">{fmt(spent)}</td>
                    <td
                      className={cn(
                        'px-5 py-3 text-right font-medium',
                        rem >= 0 ? 'text-green-600' : 'text-red-600',
                      )}
                    >
                      {fmt(rem)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function BudgetPage() {
  // Ties each label to its field, so a screen reader names it.
  const fieldId = useId();
  const [tab, setTab] = useState<'current' | 'history'>('current');
  const [year, setYear] = useState(CURRENT_YEAR);

  const {
    data: budget,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ['society-budget', year],
    queryFn: () => api.get<Budget | null>(`/societies/budget?year=${year}`),
  });

  const {
    data: historyBudgets,
    isLoading: histLoading,
    isError: histError,
    refetch: histRefetch,
  } = useQuery({
    queryKey: ['society-budget-history'],
    queryFn: () => api.get<Budget[]>('/societies/budget/history'),
    enabled: tab === 'history',
  });

  return (
    <div className="p-5 lg:px-8 lg:py-6">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Society Budget</h1>
        <p className="mt-1 text-sm text-gray-500">Publish and manage annual society budgets</p>
      </div>

      <div className="mb-6 flex gap-2">
        {(['current', 'history'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={cn(
              'rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
              tab === t
                ? 'border-primary-500 bg-primary-500 text-white'
                : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300',
            )}
          >
            {t === 'current' ? 'Current Year' : 'History'}
          </button>
        ))}
      </div>

      {tab === 'current' && (
        <div>
          <div className="mb-6 flex items-center gap-3">
            <label htmlFor={`${fieldId}-year`} className="text-sm font-medium text-gray-600">
              Year:
            </label>
            <input
              id={`${fieldId}-year`}
              type="number"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="w-24 rounded-lg border border-gray-200 px-3 py-1.5 text-sm outline-none focus:border-primary-400"
            />
          </div>

          {isLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-24 animate-pulse rounded-2xl bg-gray-100" />
              ))}
            </div>
          ) : isError ? (
            <ErrorState
              onRetry={refetch}
              message="Budget data couldn't be loaded. Please try again."
            />
          ) : !budget ? (
            <PublishForm onPublished={() => {}} />
          ) : (
            <BudgetDetail budget={budget} />
          )}
        </div>
      )}

      {tab === 'history' && (
        <div>
          {histLoading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 animate-pulse rounded-2xl bg-gray-100" />
              ))}
            </div>
          ) : histError ? (
            <ErrorState onRetry={histRefetch} message="Budget history couldn't be loaded." />
          ) : !historyBudgets?.length ? (
            <div className="flex flex-col items-center rounded-2xl border border-gray-200 bg-white py-16 text-center shadow-sm">
              <PiggyBank className="mb-3 h-10 w-10 text-gray-300" />
              <p className="text-sm font-medium text-gray-700">No budget history yet</p>
              <p className="mt-1 text-xs text-gray-400">
                Past annual budgets will appear here once published
              </p>
            </div>
          ) : (
            <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-50">
                      <th className="px-5 py-3 text-left text-xs font-medium text-gray-500">
                        Year
                      </th>
                      <th className="px-5 py-3 text-right text-xs font-medium text-gray-500">
                        Total Budget
                      </th>
                      <th className="px-5 py-3 text-right text-xs font-medium text-gray-500">
                        Spent
                      </th>
                      <th className="px-5 py-3 text-right text-xs font-medium text-gray-500">
                        Utilization
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyBudgets.map((b) => {
                      const spent = b.totalSpent ?? 0;
                      const pct = b.totalBudget > 0 ? Math.round((spent / b.totalBudget) * 100) : 0;
                      const fmt = (n: number) =>
                        new Intl.NumberFormat('en-IN', {
                          style: 'currency',
                          currency: 'INR',
                          maximumFractionDigits: 0,
                        }).format(n);
                      return (
                        <tr
                          key={b.id}
                          className="border-b border-gray-50 last:border-0 hover:bg-gray-50/50"
                        >
                          <td className="px-5 py-3 font-semibold text-gray-900">{b.year}</td>
                          <td className="px-5 py-3 text-right text-gray-600">
                            {fmt(b.totalBudget)}
                          </td>
                          <td className="px-5 py-3 text-right text-gray-600">{fmt(spent)}</td>
                          <td className="px-5 py-3 text-right">
                            <span
                              className={cn(
                                'rounded-full px-2.5 py-1 text-xs font-medium',
                                pct > 90
                                  ? 'bg-red-100 text-red-700'
                                  : pct > 70
                                    ? 'bg-amber-100 text-amber-700'
                                    : 'bg-green-100 text-green-700',
                              )}
                            >
                              {pct}%
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
