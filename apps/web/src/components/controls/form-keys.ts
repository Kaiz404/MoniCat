import type { KeyboardEvent } from 'react';

/** Enter in a field saves and Escape leaves. The screen's own keys hear neither. */
export function formKeys(onSave: () => void, onLeave: () => void) {
  return (event: KeyboardEvent) => {
    const run = event.key === 'Escape' ? onLeave : event.key === 'Enter' && event.target instanceof HTMLInputElement ? onSave : null;
    if (!run) return;
    event.preventDefault();
    event.stopPropagation();
    run();
  };
}
