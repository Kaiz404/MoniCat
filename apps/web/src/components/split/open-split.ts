'use client';

import type { SplitDefinition } from '@repo/types';
import { setShell } from '@/components/shell/shell-store';

export function openSplit(billIds: string[], definition?: SplitDefinition): void {
  if (!billIds.length) return;
  setShell({ split: { billIds, definition, go: true } });
}
