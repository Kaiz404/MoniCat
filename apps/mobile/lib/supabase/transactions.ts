import {
  type StoredRow,
  planBalanceCorrection,
  planTransaction,
  planTransactionEdit,
  planTransactionsDelete,
  planTransfer,
  toFinanceTransaction,
  type FinanceTransaction,
  type BalanceCorrection,
  type TransferInput,
} from '@repo/core';
import { transactions$ } from '@/lib/store';
import { getRecordValues, hasRow, patchRow } from '@/lib/store/helpers';
import { commit, ledgerView, planContext } from '@/lib/store/writes';
import {
  type CreateTransaction,
  type TransactionSource,
  type UpdateTransaction,
} from '@repo/types';

type TransactionRow = StoredRow<'transactions'>;

const RECENT_LIMIT = 500;

/** The newest `RECENT_LIMIT`, adapted only as far as that: every capture reads them, and a ledger holds thousands. */
export async function getTransactions(): Promise<FinanceTransaction[]> {
  const dateOf = (row: TransactionRow) => String(row.transaction_date || row.created_at || '');
  const rows = getRecordValues<TransactionRow>(transactions$).sort((a, b) => {
    const [left, right] = [dateOf(a), dateOf(b)];
    return left < right ? 1 : left > right ? -1 : 0;
  });
  const recent: FinanceTransaction[] = [];
  for (const row of rows) {
    if (recent.length === RECENT_LIMIT) break;
    const transaction = toFinanceTransaction(row);
    if (transaction) recent.push(transaction);
  }
  return recent;
}

/** The row a plan just inserted. */
function inserted(id: string): FinanceTransaction {
  return toFinanceTransaction(transactions$[id].peek() as TransactionRow)!;
}

export async function updateTransaction(id: string, data: UpdateTransaction): Promise<void> {
  const ctx = await planContext();
  commit(planTransactionEdit(id, data, ledgerView(), ctx));
}

export type PlaceCoordsUpdate = {
  latitude: number | null;
  longitude: number | null;
  placeCoordsAt: string | null;
};

export function setPlaceCoords(id: string, update: PlaceCoordsUpdate): void {
  patchRow(transactions$, id, {
    location_latitude: update.latitude,
    location_longitude: update.longitude,
    place_coords_at: update.placeCoordsAt,
    updated_at: new Date().toISOString(),
  });
}

export function transactionExists(id: string): boolean {
  return hasRow(transactions$, id);
}

export async function createTransaction(
  data: CreateTransaction,
  source: TransactionSource,
  options?: { id?: string },
) {
  const ctx = await planContext();
  return inserted(commit(planTransaction(data, source, ledgerView(), ctx, options?.id)).id);
}

export async function createTransfer(data: TransferInput, source: TransactionSource) {
  const ctx = await planContext();
  return inserted(commit(planTransfer(data, source, ledgerView(), ctx)).id);
}

export async function createBalanceCorrection(walletId: string, correction: BalanceCorrection) {
  const ctx = await planContext();
  return inserted(commit(planBalanceCorrection(walletId, correction, ledgerView(), ctx)).id);
}

export async function deleteTransaction(id: string) {
  commit(planTransactionsDelete([id], ledgerView(), await planContext()));
}

/** `path` is where the photo sits in the `receipts` bucket. */
export function setTransactionReceipt(id: string, path: string): void {
  patchRow(transactions$, id, {
    receipt_image_url: path,
    updated_at: new Date().toISOString(),
  });
}
