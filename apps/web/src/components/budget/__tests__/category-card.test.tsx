import { budgetNote } from '@repo/core';
import type { MinorAmount } from '@repo/types';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { BudgetLine } from '@/lib/budget-view';
import { CategoryCard } from '../category-card';

const none = () => {};
const minor = (value: number) => value as MinorAmount;

function line(budget: number | null): BudgetLine {
  const budgetMinor = budget === null ? null : minor(budget);
  return {
    categoryId: 'transport',
    name: 'Transportation',
    icon: 'car',
    color: '#75A0FB',
    spentMinor: minor(12000),
    budgetMinor,
    note: budgetNote(minor(12000), budgetMinor, 'MYR'),
    lastMonthMinor: minor(0),
    months: [],
  };
}

function card(budget: number | null, draft: string | null = null, editable = true) {
  return renderToStaticMarkup(
    <CategoryCard line={line(budget)} meta="4 payments" currency="MYR" daysLeft={8} editable={editable} draft={draft} onEdit={none} onDraft={none} onSave={none} onCancel={none} onAsk={none} />,
  );
}

describe("a category's card", () => {
  it('sums the category up in its own colour', () => {
    const html = card(30000);
    expect(html).toContain('--card-color:#75A0FB');
    expect(html).toContain('RM120.00');
    expect(html).toContain('RM180.00 left');
    expect(html).toContain('8 days left');
    expect(html).toContain('Budget RM300.00');
  });

  it('offers Set a budget and Ask Moni with no budget, and no bar', () => {
    const html = card(null);
    expect(html).toContain('Set a budget');
    expect(html).toContain('Ask Moni');
    expect(html).not.toContain('progressbar');
  });

  it('keeps the total in place and follows the amount while a budget is typed', () => {
    const html = card(30000, '200');
    expect(html).toContain('RM120.00');
    expect(html).toContain('RM80.00 left');
    expect(html).toContain('value="200"');
  });

  it('keeps an over-budget panel while a bigger budget is typed', () => {
    expect(card(10000)).toContain('data-over="true"');
    const html = card(10000, '500');
    expect(html).toContain('data-panel="true"');
    expect(html).not.toContain('data-over');
  });

  it("only shows a past month's budget", () => {
    expect(card(30000, null, false)).toContain('Budget RM300.00');
    expect(card(30000, null, false)).not.toContain('<button');
    expect(card(null, null, false)).not.toContain('<button');
  });
});
