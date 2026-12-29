/** Headless code has no StoreSyncActivator, so without this a write sits in MMKV until the next app open. */
import { observe, syncState, type Observable } from '@legendapp/state';

import { startStoreSync } from '@/lib/auth/device-account';
import { legendPersistPlugin } from '@/lib/mmkv/legend-store';
import { authReady$, store, whenStoreSynced } from '@/lib/store';
import { supabase } from '@/lib/supabase/client';

const SYNC_WAIT_MS = 10_000;
const POLL_MS = 100;

let starting: Promise<boolean> | null = null;

async function start(): Promise<boolean> {
  const { data } = await supabase.auth.getSession();
  if (!data.session?.user) return false;
  // Legend-State skips remote I/O for a root no one observes. These last as long as the process.
  for (const obs$ of store.all) observe(() => obs$.get());
  await startStoreSync();
  return true;
}

export async function ensureStoreSync(): Promise<boolean> {
  if (!starting && authReady$.peek()) {
    await whenStoreSynced();
    return true;
  }
  starting ??= start().finally(() => {
    starting = null;
  });
  return starting;
}

/** `''` stands for the whole table. */
function unsyncedRowIds(table$: Observable<unknown>): string[] {
  const pending = syncState(table$).peek().getPendingChanges?.() ?? {};
  return Object.keys(pending).map((path) => path.split('/')[0] ?? '');
}

function hasRow(tables: Observable<unknown>[], id: string): boolean {
  return tables.some((table$) => {
    const rows = table$.peek() as Record<string, unknown> | null | undefined;
    return rows?.[id] != null;
  });
}

function isSynced(tables: Observable<unknown>[], rowIds: readonly string[] | undefined): boolean {
  if (rowIds && !rowIds.every((id) => hasRow(tables, id))) return false;
  return tables.every((table$) => {
    const unsynced = unsyncedRowIds(table$);
    if (!rowIds) return unsynced.length === 0;
    return !unsynced.some((id) => id === '' || rowIds.includes(id));
  });
}

export async function waitForSync(
  tables: Observable<unknown>[],
  { rowIds, timeoutMs = SYNC_WAIT_MS }: { rowIds?: readonly string[]; timeoutMs?: number } = {},
): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  // Legend-State records a write as pending a few microtasks after the set.
  await new Promise((resolve) => setTimeout(resolve, 0));
  while (!isSynced(tables, rowIds)) {
    if (Date.now() >= deadline) {
      // A headless run hears no background event, and a rolled-back update drops an unsent row its snapshot lacks.
      legendPersistPlugin.writeSnapshots();
      return false;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  return true;
}

export async function withStore(
  tables: Observable<unknown>[],
  run: () => Promise<void>,
): Promise<void> {
  if (!(await ensureStoreSync())) return;
  await run();
  await waitForSync(tables);
}
