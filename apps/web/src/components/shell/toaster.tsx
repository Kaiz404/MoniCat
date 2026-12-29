'use client';

import { bindPersistentLayer } from '@ui-sdk/core';
import { useEffect, useRef } from 'react';
import { Icon } from '@/components/icon';
import { Glyph } from '@/components/ledger/glyph';
import { dismissToast, undoToast, useToast, type ToastTone } from './shell-store';

const TOAST_MS: Record<ToastTone, number | null> = { done: 4000, info: 4000, undone: 2000, error: null };
const TOAST_ICON: Record<ToastTone, string> = { done: 'check-circle', undone: 'undo', error: 'alert-circle', info: 'information-outline' };

/** A ui-sdk persistent layer, so Undo works under a confirm and pressing it never closes an open popover. */
export function Toaster() {
  const toast = useToast();
  const slot = useRef<HTMLDivElement>(null);
  useEffect(() => (toast && slot.current ? bindPersistentLayer(slot.current) : undefined), [toast]);
  if (!toast) return null;
  return (
    <div ref={slot} className="toast-slot">
      <div key={toast.id} role="status" className="toast motion-rise" data-tone={toast.tone}>
        <Glyph name={TOAST_ICON[toast.tone]} size={20} className="toast-icon" />
        <span style={{ fontSize: 14, lineHeight: '19px' }}>{toast.text}</span>
        {toast.undo && (
          <button type="button" className="toast-action press" onClick={() => undoToast()}>
            <Icon name="undo" size={18} />
            Undo
            <span className="kbd kbd-on-ink" data-only="sidebar rail rail-one-column">
              Ctrl Z
            </span>
          </button>
        )}
        {toast.retry && (
          <button
            type="button"
            className="toast-action press"
            onClick={() => {
              dismissToast(toast.id);
              toast.retry?.();
            }}
          >
            <Icon name="refresh" size={18} />
            Try again
          </button>
        )}
        {toast.tone === 'error' && (
          <button type="button" className="toast-action toast-close press" aria-label="Close" onClick={() => dismissToast(toast.id)}>
            <Icon name="close" size={18} />
          </button>
        )}
        {TOAST_MS[toast.tone] !== null && (
          <span
            aria-hidden="true"
            className="toast-timer"
            style={{ animationDuration: `${TOAST_MS[toast.tone]}ms` }}
            onAnimationEnd={() => dismissToast(toast.id)}
          />
        )}
      </div>
    </div>
  );
}
