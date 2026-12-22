import type { CaptureDraft, CaptureSource } from '@/lib/capture/capture-stage';
import { locationColumns, type EntryPlaceInput } from '@/lib/capture/entry-place';
import { createTransaction } from '@/lib/supabase/transactions';

/** Never goes through the Review queue; a scanned receipt's lines go in `metadata.receipt` for a split by item. */
export async function approveCapture(
  draft: CaptureDraft & { walletId: string },
  source: CaptureSource,
  place: EntryPlaceInput,
) {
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
