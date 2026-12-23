'use client';

export type BudgetEdit = { categoryId: string; at: 'table' | 'pane'; draft: string };

/** Its keys stop here so the screen's own Esc (close the pane) never runs as well. */
export function BudgetEditor({
  name,
  draft,
  at,
  onDraft,
  onSave,
  onCancel,
}: {
  name: string;
  draft: string;
  at: BudgetEdit['at'];
  onDraft: (draft: string) => void;
  onSave: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="edit-capsule" data-at={at}>
      <span>RM</span>
      <input
        type="text"
        inputMode="numeric"
        autoFocus
        aria-label={`${name} in ringgit, editing`}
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
