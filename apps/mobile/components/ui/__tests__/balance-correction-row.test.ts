import { decimalToMinor } from '@repo/types';
import { rowAmount, rowMeta } from '@/components/ui/transaction-row';
import { expense } from '@/lib/wallets/__tests__/balance-fixture';
import { transactionRow } from '@repo/core';

jest.mock('uniwind', () => ({
  useCSSVariable: (names: string[]) => names.map(() => undefined),
  useUniwind: () => ({ theme: 'light' }),
}));

const lookups = { categoriesById: {}, walletNames: { maybank: 'Maybank' } };

describe('transactionRow for a balance correction', () => {
  it('reads Balance correction, not in budgets, whatever the stored title', () => {
    const row = transactionRow(
      expense('c1', '2026-10-14T06:06:00.000Z', {
        merchant: null,
        description: 'Balance adjustment',
        amountMinor: decimalToMinor('3.60'),
        analysisExcluded: true,
        balanceCorrection: true,
      }),
      lookups,
    );
    expect([row.title, rowMeta(row, 'category'), rowAmount(row)]).toEqual([
      'Balance correction',
      'Not in budgets, Maybank',
      '−RM3.60',
    ]);
  });
});

describe('rowMeta for a row titled by its category', () => {
  it('leads with the wallet, so the category is said once', () => {
    const row = transactionRow(
      expense('t1', '2026-10-14T06:06:00.000Z', {
        merchant: null,
        description: null,
        categoryId: 'food',
        amountMinor: decimalToMinor('12.00'),
      }),
      { ...lookups, categoriesById: { food: { name: 'Food & Dining', icon: null, color: null } } },
    );
    expect([row.title, rowMeta(row, 'category')]).toEqual(['Food & Dining', 'Maybank']);
  });
});

describe("rowMeta for a payment with the user's own name", () => {
  const meta = (over: object, lead: 'category' | 'date') =>
    rowMeta(transactionRow(expense('t1', '2026-10-14T06:06:00.000Z', { amountMinor: decimalToMinor('12.00'), ...over }), lookups), lead);

  it('says who was paid, in place of the category and after the date', () => {
    expect(meta({ title: 'Launch week ads', merchant: 'Facebook' }, 'category')).toBe('Facebook, Maybank');
    expect(meta({ title: 'Launch week ads', merchant: 'Facebook' }, 'date')).toMatch(/^[^,]+, Facebook, Maybank$/);
  });

  it('says nothing more when the title is the merchant, or there is none', () => {
    expect(meta({ title: null, merchant: 'Facebook' }, 'date')).not.toContain('Facebook');
    expect(meta({ title: 'Lunch', merchant: null }, 'category')).toBe('No category, Maybank');
  });
});
