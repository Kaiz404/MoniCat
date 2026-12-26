import type { CaptureDraft, CaptureSource } from '@/lib/capture/capture-stage';
import { locationColumns, type EntryPlaceInput } from '@/lib/capture/entry-place';
import { createTransaction, createTransfer } from '@/lib/supabase/transactions';

/** Never goes through the Review queue; a scanned receipt's lines go in `metadata.receipt` for a split by item. */
export async function approveCapture(
  draft: CaptureDraft & { walletId: string },
  source: CaptureSource,
  place: EntryPlaceInput,
) {
  if (draft.kind === 'transfer') {
    if (!draft.toWalletId) throw new Error('Choose the wallet it went to.');
    return createTransfer(
      {
        fromWalletId: draft.walletId,
        toWalletId: draft.toWalletId,
        amountMinor: draft.amountMinor,
        description: draft.merchant.trim() || null,
        transactionDate: draft.transactionDate,
      },
      source,
    );
  }
  return createTransaction(
    {
      walletId: draft.walletId,
      amountMinor: draft.amountMinor,
      type: draft.kind,
      categoryId: draft.categoryId,
      merchant: draft.merchant.trim() || null,
      transactionDate: draft.transactionDate,
      ...(draft.receipt ? { metadata: { receipt: draft.receipt } } : {}),
      ...locationColumns(place, draft.merchant),
    },
    source,
  );
}
