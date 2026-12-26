import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Chip } from '@/components/ui/chip';
import { tid } from '@/lib/test-ids';

/**
 * What every several-at-once picker shares: ticks held until Apply, with Select all and Cancel. No filter
 * is an empty list: it opens with everything ticked, and ticking everything applies as none.
 */
export function useMultiPick({
  ids,
  selectedIds,
  onApply,
  onDismiss,
}: {
  ids: readonly string[];
  selectedIds: readonly string[];
  onApply: (ids: string[]) => void;
  onDismiss: () => void;
}) {
  const [draft, setDraft] = useState<ReadonlySet<string>>(
    () => new Set(selectedIds.length > 0 ? selectedIds : ids),
  );
  const every = ids.every((id) => draft.has(id));
  const toggle = (id: string) => {
    const next = new Set(draft);
    if (!next.delete(id)) next.add(id);
    setDraft(next);
  };
  return {
    picked: draft,
    toggle,
    headerAction: (
      <Chip
        testID={tid('sheet', 'select-all')}
        label={every ? 'Clear' : 'Select all'}
        onPress={() => setDraft(new Set(every ? [] : ids))}
      />
    ),
    actions: (
      <>
        <Button
          testID={tid('sheet', 'cancel')}
          className="flex-1"
          pinned
          variant="secondary"
          label="Cancel"
          onPress={onDismiss}
        />
        <Button
          testID={tid('sheet', 'apply')}
          className="flex-1"
          pinned
          label="Apply"
          disabled={draft.size === 0}
          onPress={() => onApply(every ? [] : ids.filter((id) => draft.has(id)))}
        />
      </>
    ),
  };
}
