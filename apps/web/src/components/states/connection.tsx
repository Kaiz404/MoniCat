'use client';

import { when } from '@legendapp/state';
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { showToast } from '@/components/shell/shell-store';
import { Glyph } from '@/components/ledger/glyph';
import { clockTime } from '@repo/core';
import { browserZone } from '@/lib/browser-zone';
import { moniStore } from '@/lib/moni-store';
import { warnWhilePending } from '@/lib/pending-writes';
import './states.css';

/** When the tab last had the network: the numbers on screen are as of then. */
let offlineSince: string | null = null;

function subscribe(listener: () => void) {
  const offline = () => {
    offlineSince = new Date().toISOString();
    listener();
  };
  window.addEventListener('offline', offline);
  window.addEventListener('online', listener);
  return () => {
    window.removeEventListener('offline', offline);
    window.removeEventListener('online', listener);
  };
}

/** True while the browser has a network; the server render and the first paint count as online. */
export function useOnline(): boolean {
  return useSyncExternalStore(subscribe, () => navigator.onLine, () => true);
}

export function useLeaveWarning() {
  useEffect(() => {
    const warn = warnWhilePending(moniStore().all);
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
}

const unsent = () => {
  const { writes$ } = moniStore();
  return writes$.waiting.get() + writes$.refused.get();
};
const changes = (n: number) => (n === 1 ? '1 change' : `${n} changes`);

function sayUnsent() {
  const left = unsent();
  showToast({
    text: `Couldn't sync ${changes(left)}. ${left === 1 ? "It's" : "They're"} safe in this tab.`,
    tone: 'error',
    retry: () => void retry(),
  });
}

async function retry() {
  const synced = await moniStore()
    .retryNow()
    .catch(() => false);
  if (unsent() > 0) sayUnsent();
  else showToast(synced ? { text: 'Synced', tone: 'info' } : { text: "Still couldn't sync. Try again later.", tone: 'error' });
}

/** The store sends the writes and counts them; this only watches the count drain. */
export function useReconnectToast() {
  const online = useOnline();
  const was = useRef(online);
  useEffect(() => {
    if (online === was.current) return;
    was.current = online;
    if (!online) return;
    const before = unsent();
    void Promise.race([when(() => unsent() === 0), new Promise((resolve) => setTimeout(resolve, 15_000))]).then(() => {
      if (unsent() > 0) sayUnsent();
      else showToast({ text: before > 0 ? `Back online. ${changes(before)} synced.` : 'Back online', tone: 'info' });
    });
  }, [online]);
}

export function OfflineBanner() {
  const online = useOnline();
  if (online) return null;
  return (
    <div role="status" className="offline-banner">
      <span className="offline-icon">
        <Glyph name="cloud-off-outline" size={20} />
      </span>
      <span className="offline-text">
        <b>You&apos;re offline.</b>
        <span>New spends and edits save in this tab and sync when you&apos;re back. Moni chat, Review and Import wait for a connection. Keep this tab open.</span>
      </span>
      {offlineSince && <span className="num offline-time">Updated {clockTime(offlineSince, { zone: browserZone() })}</span>}
    </div>
  );
}
