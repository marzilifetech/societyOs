/**
 * src/lib/budget.ts — the admin Budget page.
 *
 * What would make these fail: Save sending the breakdown rows as the API
 * returned them — with remaining, utilisationPct and percentage — at a DTO
 * that forbids unknown properties, so every save came back 400; a new
 * budget published for the current year while the office was looking at
 * another; categories that add up to more than the total let through; an
 * amount typed with commas or a ₹ read as nothing.
 */
import { describe, expect, it } from 'vitest';

import {
  budgetErrors,
  budgetFormFrom,
  budgetTotals,
  createBudgetPayload,
  hasBudgetErrors,
  rupeeAmount,
  updateBudgetPayload,
  utilisationTone,
  yearOptions,
} from '@/lib/budget';

const form = {
  total: '5,00,000',
  lines: [
    { name: ' Security ', allocated: '2,00,000', spent: '50000' },
    { name: 'Gardening', allocated: '₹1,00,000', spent: '' },
    { name: '', allocated: '', spent: '' },
  ],
};

describe('rupeeAmount', () => {
  it('reads an amount typed with commas, spaces or a ₹', () => {
    expect(rupeeAmount('₹ 5,00,000')).toBe(500000);
    expect(rupeeAmount('1250.50')).toBe(1250.5);
    expect(rupeeAmount('')).toBeNaN();
    expect(rupeeAmount('five')).toBeNaN();
  });
});

describe('budgetErrors', () => {
  it('accepts a budget whose categories fit inside the total', () => {
    expect(hasBudgetErrors(budgetErrors(form))).toBe(false);
  });

  it('asks for a total, a name for each category used, and real amounts', () => {
    const errors = budgetErrors({
      total: '',
      lines: [
        { name: '', allocated: '1000', spent: '' },
        { name: 'Water', allocated: 'lots', spent: '-5' },
      ],
    });
    expect(errors.total).toBe('Enter the total budget in rupees.');
    expect(errors.lines).toEqual([
      { name: 'Name this category.' },
      { allocated: 'Enter an amount in rupees.', spent: 'Enter an amount, or leave it blank.' },
    ]);
  });

  it('refuses categories that add up to more than the total', () => {
    const errors = budgetErrors({
      total: '100000',
      lines: [{ name: 'Security', allocated: '150000', spent: '' }],
    });
    expect(errors.overall).toBe(
      'The categories add up to ₹1,50,000, more than the ₹1,00,000 total.',
    );
    expect(hasBudgetErrors(errors)).toBe(true);
  });
});

describe('payloads', () => {
  it('publishes for the year on screen, with the categories in use', () => {
    expect(createBudgetPayload(2025, form)).toEqual({
      year: 2025,
      totalBudget: 500000,
      breakdown: [
        { name: 'Security', allocated: 200000, spent: 50000 },
        { name: 'Gardening', allocated: 100000, spent: 0 },
      ],
    });
  });

  it('saves only the fields the API accepts', () => {
    const body = updateBudgetPayload(form);
    expect(body).toEqual({
      totalBudget: 500000,
      breakdown: [
        { name: 'Security', allocated: 200000, spent: 50000 },
        { name: 'Gardening', allocated: 100000, spent: 0 },
      ],
    });
    for (const line of body.breakdown) {
      expect(Object.keys(line).sort()).toEqual(['allocated', 'name', 'spent']);
    }
  });
});

describe('budgetFormFrom', () => {
  it('fills the form from a budget the API returned', () => {
    expect(
      budgetFormFrom({
        totalBudget: 500000,
        breakdown: [
          {
            name: 'Security',
            allocated: 200000,
            spent: 0,
            remaining: 200000,
            utilisationPct: 0,
          },
        ],
      }),
    ).toEqual({
      total: '500000',
      lines: [{ name: 'Security', allocated: '200000', spent: '' }],
    });
  });
});

describe('budgetTotals and utilisationTone', () => {
  it('adds up the form as it is typed', () => {
    expect(budgetTotals(form)).toEqual({
      total: 500000,
      allocated: 300000,
      spent: 50000,
      remaining: 450000,
      unallocated: 200000,
      pct: 10,
    });
  });

  it('warns as spending nears the total, and past it', () => {
    expect(utilisationTone(40)).toBe('success');
    expect(utilisationTone(90)).toBe('warning');
    expect(utilisationTone(101)).toBe('danger');
  });
});

describe('yearOptions', () => {
  it('offers next year, this year, last year and every year published, newest first', () => {
    expect(yearOptions(2026, [2021, 2026])).toEqual([2027, 2026, 2025, 2021]);
  });
});
