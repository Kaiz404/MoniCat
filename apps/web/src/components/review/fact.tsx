import { reviewStatus, timesFiled, type FinanceProposal, type FinanceTransaction, type FinanceWallet } from '@repo/core';
import type { ReactNode } from 'react';
import { Bubble } from '@/components/ledger/glyph';

/** What a capture, with its edits, still needs from the user, or how Moni came to file it. */
export function StatusPill({ capture, transactions }: { capture: FinanceProposal; transactions: readonly FinanceTransaction[] }) {
  const pill = reviewStatus({
    hasWallet: Boolean(capture.walletId),
    paired: Boolean(capture.pairing),
    maybeDuplicate: false,
    timesFiled: timesFiled(capture, transactions),
  });
  return (
    pill && (
      <span className="tone-pill" data-tone={pill.tone}>
        {pill.label}
      </span>
    )
  );
}

/** The category and the wallet a row is filed under. */
export function FiledAs({ category, wallet }: { category: { name: string | null; icon: string | null; color: string | null } | undefined; wallet: FinanceWallet | undefined }) {
  return (
    <>
      <Fact icon={category?.icon ?? 'help-circle-outline'} color={category?.color ?? null}>
        {category?.name ?? 'No category'}
      </Fact>
      {wallet && (
        <Fact mdi icon={wallet.icon} color={wallet.color}>
          {wallet.name}
        </Fact>
      )}
    </>
  );
}

function Fact({ icon, color, mdi, children }: { icon: string | null | undefined; color: string | null | undefined; mdi?: boolean; children: ReactNode }) {
  return (
    <span className="fact">
      <Bubble icon={icon} color={color} size={18} glyph={11} mdi={mdi} />
      <span className="fact-text">{children}</span>
    </span>
  );
}
