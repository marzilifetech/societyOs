/** The admin Budget page: the yearly budget form, its totals and payloads. */
import { formatCurrency } from '@/lib/datetime';

export type BudgetLine = { name: string; allocated: string; spent: string };
export type BudgetForm = { total: string; lines: BudgetLine[] };

export const EMPTY_LINE: BudgetLine = { name: '', allocated: '', spent: '' };

/** "₹ 5,00,000" → 500000. NaN for anything that is not an amount. */
export function rupeeAmount(text: string): number {
  const cleaned = text.replace(/[₹,\s]/g, '');
  return cleaned ? Number(cleaned) : Number.NaN;
}

const isBlank = (line: BudgetLine) =>
  !line.name.trim() && !line.allocated.trim() && !line.spent.trim();

const spentOf = (line: BudgetLine) => (line.spent.trim() ? rupeeAmount(line.spent) : 0);

type LineErrors = Partial<Record<keyof BudgetLine, string>>;
export type BudgetErrors = { total?: string; lines: LineErrors[]; overall?: string };

export function budgetErrors(form: BudgetForm): BudgetErrors {
  const total = rupeeAmount(form.total);
  const lines = form.lines.map((line): LineErrors => {
    if (isBlank(line)) return {};
    const allocated = rupeeAmount(line.allocated);
    const spent = spentOf(line);
    return {
      ...(line.name.trim() ? {} : { name: 'Name this category.' }),
      ...(Number.isFinite(allocated) && allocated >= 0
        ? {}
        : { allocated: 'Enter an amount in rupees.' }),
      ...(Number.isFinite(spent) && spent >= 0
        ? {}
        : { spent: 'Enter an amount, or leave it blank.' }),
    };
  });
  const { allocated } = budgetTotals(form);
  return {
    ...(Number.isFinite(total) && total > 0 ? {} : { total: 'Enter the total budget in rupees.' }),
    lines,
    ...(Number.isFinite(total) && allocated > total
      ? {
          overall: `The categories add up to ${formatCurrency(allocated)}, more than the ${formatCurrency(total)} total.`,
        }
      : {}),
  };
}

export function hasBudgetErrors(errors: BudgetErrors): boolean {
  return Boolean(
    errors.total || errors.overall || errors.lines.some((l) => Object.keys(l).length > 0),
  );
}

/**
 * Exactly the fields BudgetLineItemDto declares. Sending the rows as the API
 * returned them (with remaining, utilisationPct, percentage) at a DTO that
 * forbids unknown properties made every save come back 400.
 */
function linesPayload(form: BudgetForm) {
  return form.lines
    .filter((line) => !isBlank(line))
    .map((line) => ({
      name: line.name.trim(),
      allocated: rupeeAmount(line.allocated) || 0,
      spent: spentOf(line) || 0,
    }));
}

/** For the year on screen — the form used to default to the current year. */
export function createBudgetPayload(year: number, form: BudgetForm) {
  return { year, totalBudget: rupeeAmount(form.total), breakdown: linesPayload(form) };
}

export function updateBudgetPayload(form: BudgetForm) {
  return { totalBudget: rupeeAmount(form.total), breakdown: linesPayload(form) };
}

const amountText = (n: number | null | undefined) => (n ? String(n) : '');

/** From a budget as the API returns it; the computed fields are left behind. */
export function budgetFormFrom<
  L extends { name: string; allocated: number; spent?: number },
>(budget: { totalBudget: number; breakdown: L[] }): BudgetForm {
  return {
    total: amountText(budget.totalBudget),
    lines: budget.breakdown.map((b) => ({
      name: b.name,
      allocated: amountText(b.allocated),
      spent: amountText(b.spent),
    })),
  };
}

/** The form's sums, as typed; blank or broken amounts count as nothing. */
export function budgetTotals(form: BudgetForm) {
  const n = (x: number) => (Number.isFinite(x) ? x : 0);
  const total = n(rupeeAmount(form.total));
  const used = form.lines.filter((line) => !isBlank(line));
  const allocated = used.reduce((sum, l) => sum + n(rupeeAmount(l.allocated)), 0);
  const spent = used.reduce((sum, l) => sum + n(spentOf(l)), 0);
  return {
    total,
    allocated,
    spent,
    remaining: total - spent,
    unallocated: total - allocated,
    pct: total > 0 ? Math.round((spent / total) * 1000) / 10 : 0,
  };
}

export function utilisationTone(pct: number): 'success' | 'warning' | 'danger' {
  if (pct > 100) return 'danger';
  if (pct > 85) return 'warning';
  return 'success';
}

/** Next year, this year, last year and every year published, newest first. */
export function yearOptions(current: number, published: number[]): number[] {
  return [...new Set([current + 1, current, current - 1, ...published])].sort((a, b) => b - a);
}
