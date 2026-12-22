import { planSplitEdit, planSplitRecord, planSplitUndo } from '@repo/core';
import { splitDefinitionSchema, type SplitDefinition } from '@repo/types';

import { commitUndoable, ledgerView, planContext } from '@/lib/store/writes';

function parsed(definition: SplitDefinition): SplitDefinition {
  const result = splitDefinitionSchema.safeParse(definition);
  if (!result.success) throw new Error(result.error.errors[0]?.message ?? 'Invalid split');
  return result.data;
}

export async function recordSplit(definition: SplitDefinition) {
  const ctx = await planContext();
  return commitUndoable(planSplitRecord(parsed(definition), ledgerView(), ctx));
}

export async function editSplit(splitId: string, definition: SplitDefinition) {
  const ctx = await planContext();
  return commitUndoable(planSplitEdit(splitId, parsed(definition), ledgerView(), ctx));
}

export async function undoSplit(splitId: string): Promise<() => void> {
  const ctx = await planContext();
  return commitUndoable(planSplitUndo(splitId, ledgerView(), ctx)).undo;
}
