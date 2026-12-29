'use client';

import { currencyName, currencySymbol } from '@repo/core';

export type BudgetEdit = { categoryId: string; at: 'table' | 'pane'; draft: string };

/** Its keys stop here so the screen's own Esc (close the pane) never runs as well. */
export function BudgetEditor({
  name,
  draft,
  currency,
  onDraft,
  onSave,
  onCancel,
}: {
  name: string;
  draft: string;
  currency: string;
  onDraft: (draft: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="edit-capsule">
      <span>{currencySymbol(currency)}</span>
      <input
        type="text"
        inputMode="numeric"
        autoFocus
        aria-label={`${name} in ${currencyName(currency).plural}, editing`}
        value={draft}
        onChange={(event) => onDraft(event.target.value)}
        onClick={(event) => event.stopPropagation()}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            onSave();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            onCancel();
          }
        }}
      />
      <div className="edit-hint" role="note">
        <span className="kbd">Enter</span>Save<span className="kbd">Esc</span>Cancel
      </div>
    </div>
  );
}
