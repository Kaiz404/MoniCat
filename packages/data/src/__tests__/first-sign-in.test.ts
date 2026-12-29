import { observe, syncState } from '@legendapp/state';
import { SYNCED_TABLES } from '@repo/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { memoryPersist } from '../persist';
import { createMoniStore } from '../store';
import { fakeSupabase } from './fake-supabase';

describe('a first sign-in', () => {
  it('asks once for each table and the profile, though the screens watched them before sign-in', async () => {
    const { server, supabase } = fakeSupabase();
    server.latency = () => 50;
    for (const table of SYNCED_TABLES) server.tables.set(table, []);
    server.tables.set('wallets', [{ id: 'w1', user_id: 'user-1', name: 'Cash', currency: 'MYR', deleted: false }]);
    const store = createMoniStore({ supabase, persist: memoryPersist(), uuid: () => 'generated-id', platform: 'android' });
    store.all.forEach((obs$) => observe(() => obs$.get()));

    await store.startSync({ fullReset: true });
    await vi.waitFor(() => expect(store.firstPull('splits')).toBe('landed'));

    expect(server.calls.filter((call) => call.startsWith('list ')).sort()).toEqual(
      [...SYNCED_TABLES.map((table) => `list ${table} 0-999`), 'list profiles'].sort(),
    );
  });
});

describe('a later launch on the rows an earlier one left', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const expense = (id: string, at: string) => ({ id, user_id: 'user-1', wallet_id: 'w1', amount: 5, currency: 'MYR', type: 'expense', deleted: false, created_at: at, updated_at: at });
  const held = expense('held', '2026-12-10T00:00:00Z');
  /** Stamped before the newest row the device holds, so a pull of what changed since passes it by. */
  const missed = expense('missed', '2026-12-09T00:00:00Z');

  /** A phone whose first launch pulled everything, and which has missed a row since. */
  async function phoneThatMissedARow() {
    const { server, supabase } = fakeSupabase();
    for (const table of SYNCED_TABLES) server.tables.set(table, []);
    server.tables.set('transactions', [held, expense('gone', '2026-12-10T00:00:00Z')]);
    const disk = memoryPersist();
    let store: ReturnType<typeof createMoniStore>;
    const launch = async () => {
      server.calls.length = 0;
      store = createMoniStore({ supabase, persist: disk, uuid: () => 'generated-id', platform: 'android' });
      store.all.forEach((obs$) => observe(() => obs$.get()));
      await store.startSync({ fullReset: true });
      await vi.advanceTimersByTimeAsync(500);
      return Object.keys(store.transactions$.peek() ?? {}).sort();
    };
    server.latency = () => 50;
    await launch();
    server.tables.set('transactions', [held, missed]);
    return { server, disk, launch, last: () => store };
  }
  const pullsOfTransactions = (calls: string[]) => calls.filter((call) => call.startsWith('list transactions'));

  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.useFakeTimers({ now: Date.parse('2026-12-20T08:00:00Z') });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('reads each whole table once a day after the last time, which puts right a missed row and one the server no longer holds', async () => {
    const { server, launch } = await phoneThatMissedARow();
    await vi.advanceTimersByTimeAsync(DAY);
    expect(await launch()).toEqual(['held', 'missed']);
    expect(pullsOfTransactions(server.calls)).toEqual(['list transactions 0-999']);
  });

  it('asks only for what changed when it opens again within the day', async () => {
    const { server, launch } = await phoneThatMissedARow();
    server.tables.get('transactions')!.push(expense('new', '2026-12-20T09:00:00Z'));
    await vi.advanceTimersByTimeAsync(DAY - 60_000);
    expect(await launch()).toEqual(['gone', 'held', 'new']);
    expect(pullsOfTransactions(server.calls)).toEqual(['list transactions 0-999']);
  });

  it('reads the whole tables again when the last full pull was cut short, even by one table', async () => {
    const { server, launch } = await phoneThatMissedARow();
    await vi.advanceTimersByTimeAsync(DAY);
    const interrupted = expense('interrupted', '2026-12-08T00:00:00Z');
    server.fail = (call) => (call.startsWith('list splits') ? { message: 'Network request failed', status: 0 } : null);
    expect(await launch()).toEqual(['held', 'missed']);

    server.fail = null;
    server.tables.get('transactions')!.push(interrupted);
    expect(await launch()).toEqual(['held', 'interrupted', 'missed']);
  });

  it.each([
    ['the feed brought a newer row', 'feed'],
    ['this phone saved a newer row', 'own'],
  ])('brings a row the feed missed at the next open, though %s after it', async (_, how) => {
    const { server, supabase } = fakeSupabase();
    for (const table of SYNCED_TABLES) server.tables.set(table, []);
    server.tables.set('transactions', [held]);
    const disk = memoryPersist();
    const launch = async () => {
      const store = createMoniStore({ supabase, persist: disk, uuid: () => 'generated-id', platform: 'android' });
      store.all.forEach((obs$) => observe(() => obs$.get()));
      await store.startSync({ fullReset: true });
      await vi.advanceTimersByTimeAsync(500);
      return store;
    };
    server.latency = () => 50;
    const store = await launch();
    const rows = server.tables.get('transactions')!;
    rows.push(expense('unseen', '2026-12-20T08:01:00Z'));
    const newer = expense('newer', '2026-12-20T08:20:00Z');
    server.clock = () => newer.updated_at;
    if (how === 'own') store.transactions$['newer']!.set(newer as never);
    else {
      rows.push(newer);
      for (const handler of server.realtime.get('transactions') ?? []) handler({ eventType: 'INSERT', new: { ...newer }, old: {} });
    }
    await vi.advanceTimersByTimeAsync(500);
    expect(Object.keys(store.transactions$.peek()!).sort()).toEqual(['held', 'newer']);

    expect(Object.keys((await launch()).transactions$.peek()!).sort()).toEqual(['held', 'newer', 'unseen']);
  });

  it('marks how far it has read only once the rows are stored, so an app killed in between reads them again', async () => {
    const { server, supabase } = fakeSupabase();
    for (const table of SYNCED_TABLES) server.tables.set(table, []);
    server.tables.set('transactions', [held]);
    const disk = memoryPersist();
    const storedAtMark: Record<string, boolean> = {};
    const flags = {
      ...disk.flags,
      set: (key: string, value: string) => {
        storedAtMark[key] = 'held' in ((disk.plugin.getTable('transactions', {}, {}) as object | undefined) ?? {});
        disk.flags.set(key, value);
      },
    };
    const store = createMoniStore({ supabase, persist: { plugin: disk.plugin, flags }, uuid: () => 'generated-id', platform: 'android' });
    store.all.forEach((obs$) => observe(() => obs$.get()));
    await store.startSync({ fullReset: true });
    await vi.advanceTimersByTimeAsync(500);
    expect(storedAtMark).toMatchObject({ 'read-to:transactions': true, 'full-pull-at': true });
  });

  it('reads the whole tables at the next open, within the day too, once this phone has lost stored rows', async () => {
    const { launch, last } = await phoneThatMissedARow();
    last().oweFullPull();
    expect(await launch()).toEqual(['held', 'missed']);
  });

  it('reads the whole tables on Retry, so it brings a row that no pull of changes would', async () => {
    const { last } = await phoneThatMissedARow();
    void last().retryNow();
    await vi.advanceTimersByTimeAsync(500);
    expect(Object.keys(last().transactions$.peek() ?? {}).sort()).toEqual(['held', 'missed']);
  });

  it('puts back a held row that differs from the server under the same stamp', async () => {
    const { server, launch, last } = await phoneThatMissedARow();
    server.tables.set('transactions', [{ ...held, amount: 7 }, expense('last', '2026-12-11T00:00:00Z')]);
    await vi.advanceTimersByTimeAsync(DAY);
    await launch();
    expect(last().transactions$['held']!.amount.peek()).toBe(7);
  });

  it('takes a stored time still to come, from a clock since set back, as none', async () => {
    const { launch } = await phoneThatMissedARow();
    vi.setSystemTime(Date.parse('2026-12-19T08:00:00Z'));
    expect(await launch()).toEqual(['held', 'missed']);
  });
});

describe('a launch on rows this device made', () => {
  it('knows how far it has read when this device made every row, so a headless start asks only for what changed', async () => {
    const { server, supabase } = fakeSupabase();
    for (const table of SYNCED_TABLES) server.tables.set(table, []);
    server.clock = () => '2026-12-10T00:00:00.000Z';
    const disk = memoryPersist();
    const launch = async () => {
      const store = createMoniStore({ supabase, persist: disk, uuid: () => 'generated-id', platform: 'android' });
      store.all.forEach((obs$) => observe(() => obs$.get()));
      await store.startSync({ fullReset: true });
      await store.whenPulled(SYNCED_TABLES);
      return store;
    };
    const first = await launch();
    first.wallets$['w1']!.set({ id: 'w1', user_id: 'user-1', name: 'Cash', type: 'cash', color: '#FB7F77', icon: 'wallet', currency: 'MYR', deleted: false });
    await vi.waitFor(() => expect(server.inserted).toEqual(['wallets w1']));

    const second = await launch();
    await vi.waitFor(() => expect(syncState(second.wallets$).lastSync.peek()).toBe(Date.parse('2026-12-10T00:00:00.000Z')));
  });
});
