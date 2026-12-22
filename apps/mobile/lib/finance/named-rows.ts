import { compactWalletNames, merchantName, type RowLookups } from '@repo/core';

export function withMerchantNames<T extends { merchant: string | null }>(
  rows: readonly T[],
  aliases: Parameters<typeof merchantName>[1],
): T[] {
  return rows.map((row) => (row.merchant ? { ...row, merchant: merchantName(row.merchant, aliases) } : row));
}

export function rowLookups(
  categories: readonly ({ id: string } & RowLookups['categoriesById'][string])[],
  wallets: readonly { id: string; name: string }[],
): RowLookups {
  return {
    categoriesById: Object.fromEntries(categories.map((category) => [category.id, category])),
    walletNames: compactWalletNames(wallets),
  };
}
