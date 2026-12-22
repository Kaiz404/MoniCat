import { batch } from '@legendapp/state';
import { debtActivities$, debts$, wallets$ } from '@/lib/store';
import { getRecordValues, patchRow } from '@/lib/store/helpers';
import { normalizeCurrency } from '@repo/core';

/** Legacy debts with no ISO currency take their first cash wallet's; run once those pulls land. */
export function repairDebtCurrencies(): void {
  const debts = getRecordValues<{ id: string; currency?: unknown }>(debts$).filter(
    (debt) => !/^[A-Z]{3}$/.test(String(debt.currency ?? '')),
  );
  if (debts.length === 0) return;
  const walletCurrency = new Map(
    getRecordValues<{ id: string; currency?: unknown }>(wallets$).map((wallet) => [
      wallet.id,
      normalizeCurrency(wallet.currency),
    ]),
  );
  const activities = getRecordValues<{
    debt_id?: string | null;
    wallet_id?: string | null;
  }>(debtActivities$);
  batch(() => {
    for (const debt of debts) {
      const currency = activities
        .filter((activity) => activity.debt_id === debt.id && activity.wallet_id)
        .map((activity) => walletCurrency.get(activity.wallet_id!))
        .find((value): value is ReturnType<typeof normalizeCurrency> => Boolean(value));
      if (currency)
        patchRow(debts$, debt.id, {
          currency,
          updated_at: new Date().toISOString(),
        });
    }
  });
}
