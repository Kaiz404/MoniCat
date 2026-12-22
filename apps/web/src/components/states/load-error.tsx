'use client';

import { useEffect } from 'react';
import { Glyph } from '@/components/ledger/glyph';
import { moniStore } from '@/lib/moni-store';
import '@/components/ledger/ledger.css';
import './states.css';

/** Said in the place of what failed, never as an empty or a zero (M4). */
export function LoadError({ what }: { what: string }) {
  useEffect(() => {
    const retry = () => void moniStore().retryNow();
    window.addEventListener('focus', retry);
    return () => window.removeEventListener('focus', retry);
  }, []);
  return (
    <div className="card-error-body" role="alert">
      <span className="tile-empty-icon">
        <Glyph name="cloud-alert-outline" size={22} />
      </span>
      <b>Couldn&apos;t load {what}</b>
      <button type="button" className="btn btn-sand press" onClick={() => void moniStore().retryNow()}>
        <Glyph name="refresh" size={18} />
        Try again
      </button>
    </div>
  );
}

export function ScreenLoadError({ label, what }: { label: string; what: string }) {
  return (
    <section className="card card-error screen-error" aria-label={label}>
      <LoadError what={what} />
    </section>
  );
}
