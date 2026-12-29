import { NotFound } from '@/components/ui/empty-tile';
import { Page } from '@/components/ui/page';
import { getDebtById } from '@/lib/supabase/debts';
import { showToast } from '@/lib/toast/toast-store';

export function DebtGone() {
  return (
    <Page
      screen="debts"
      kind="pushed"
      title="Debt"
    >
      <NotFound
        icon="handshake-outline"
        title="This debt isn't here any more"
        body="It may have been deleted on another phone."
      />
    </Page>
  );
}

/** The stored debt a change is written to; it may have gone since the page drew it. */
export async function storedDebt(id: string) {
  const stored = await getDebtById(id);
  if (!stored) throw new Error('This debt is gone');
  return stored;
}

export function debtNotSaved(error: unknown) {
  showToast({
    text: error instanceof Error ? error.message : "Couldn't save that",
    tone: 'removed',
  });
}
