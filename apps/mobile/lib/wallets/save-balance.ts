import { correctBalance, type FinanceWallet, formatSignedMoney } from '@repo/core';
import type { MinorAmount } from '@repo/types';

import { createBalanceCorrection, deleteTransaction } from '@/lib/supabase/transactions';
import { confirmWalletBalance } from '@/lib/supabase/wallets';
import { showToast } from '@/lib/toast/toast-store';

/**
 * The balance typed on the wallet page's sheet or Edit wallet's card: one correction for the difference,
 * with Undo. Throws when the correction can't be written.
 */
export async function saveWalletBalance(wallet: FinanceWallet, balanceMinor: MinorAmount, typed: MinorAmount) {
  const previousCheck = wallet.balanceConfirmedAt;
  confirmWalletBalance(wallet.id);
  const correction = correctBalance(balanceMinor, typed);
  if (!correction) {
    showToast({ text: 'Balance checked' });
    return;
  }
  const created = await createBalanceCorrection(wallet.id, correction);
  showToast({
    text: `Correction ${formatSignedMoney(correction.type, correction.amountMinor, wallet.currency)} added`,
    undo: () => {
      void deleteTransaction(created.id);
      confirmWalletBalance(wallet.id, previousCheck);
    },
  });
}
