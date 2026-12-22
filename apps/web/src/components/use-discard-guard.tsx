'use client';

import { DISCARD_CHANGES } from '@repo/core';
import { useEffect, useState, type ReactNode } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';

/** The browser's own "Leave site?" ask; older Chromium and Safari ask only when returnValue is set. */
export function warnBeforeLeaving(event: BeforeUnloadEvent): void {
  event.preventDefault();
  event.returnValue = true;
}

export function useDiscardGuard(changed: boolean, close: () => void): { ask: (then?: () => void) => void; dialog: ReactNode } {
  const [pending, setPending] = useState<(() => void) | null>(null);

  useEffect(() => {
    if (!changed) return;
    window.addEventListener('beforeunload', warnBeforeLeaving);
    return () => window.removeEventListener('beforeunload', warnBeforeLeaving);
  }, [changed]);

  const ask = (then: () => void = close) => {
    if (changed) setPending(() => then);
    else then();
  };
  const dialog = pending && (
    <ConfirmDialog
      title={DISCARD_CHANGES.title}
      cancel={DISCARD_CHANGES.keep}
      action={DISCARD_CHANGES.discard}
      icon="trash-can-outline"
      onCancel={() => setPending(null)}
      onConfirm={() => {
        setPending(null);
        pending();
      }}
    />
  );
  return { ask, dialog };
}
