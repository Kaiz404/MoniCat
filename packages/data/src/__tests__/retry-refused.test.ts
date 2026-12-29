import { observe } from '@legendapp/state';
import { SYNCED_TABLES } from '@repo/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { memoryPersist } from '../persist';
import { createMoniStore } from '../store';
import { fakeSupabase } from './fake-supabase';

const capture = { id: 'capture-1', user_id: 'user-1', status: 'pending', transaction_id: null, created_at: '2026-12-29T12:17:43Z', updated_at: '2026-12-29T12:17:43Z', deleted: false };
const payment = (transactionDate: string) => ({
  id: 'payment-1',
  user_id: 'user-1',
  wallet_id: 'w1',
  amount: 398,
  currency: 'MYR',
  type: 'expense' as const,
  transaction_date: transactionDate,
  deleted: false,
});
const refusal = { message: 'time zone "gmt+0800" not recognized', code: '22023', status: 400 };

async function openStore() {
  const { server, supabase } = fakeSupabase();
  const persist = memoryPersist();
  for (const table of SYNCED_TABLES) server.tables.set(table, []);
  server.tables.set('proposed_transactions', [{ ...capture }]);
  server.foreignKeys.set('proposed_transactions.transaction_id', 'transactions');
  let tick = 0;
  server.clock = () => new Date(Date.UTC(2026, 11, 29, 15, 0, (tick += 1))).toISOString();
  const launch = async () => {
    const launched = createMoniStore({ supabase, persist, uuid: () => 'generated-id', platform: 'android' });
    launched.all.forEach((obs$) => observe(() => obs$.get()));
    launched.authReady$.set(true);
    await launched.enableStoreSync({ fullReset: true });
    await vi.advanceTimersByTimeAsync(100);
    return launched;
  };
  const store = await launch();
  const approve = (transactionDate = '2026-12-29T12:17:42.000Z') => {
    store.transactions$['payment-1']!.set(payment(transactionDate));
    store.proposedTransactions$['capture-1']!.assign({ status: 'approved', transaction_id: 'payment-1' });
  };
  const held = () => ({
    payments: server.tables.get('transactions')!.map((row) => [row.id, row.transaction_date]),
    capture: server.tables.get('proposed_transactions')!.map((row) => [row.status, row.transaction_id]),
  });
  return { server, store, launch, approve, held };
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Retry after Supabase refused an approved payment', () => {
  it('sends the payment again, and the capture that points at it, however long both have waited', async () => {
    const { server, store, approve, held } = await openStore();
    server.fail = (call) => (call === 'insert transactions' ? refusal : null);
    approve();
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(store.writes$.peek()).toEqual({ waiting: 1, refused: 1 });

    server.fail = null;
    void store.retryNow();
    await vi.advanceTimersByTimeAsync(500);

    expect(held()).toEqual({ payments: [['payment-1', '2026-12-29T12:17:42.000Z']], capture: [['approved', 'payment-1']] });
    expect(store.writes$.peek()).toEqual({ waiting: 0, refused: 0 });

    store.transactions$['payment-1']!.assign({ amount: 400, updated_at: new Date().toISOString() });
    await vi.advanceTimersByTimeAsync(500);
    expect(server.tables.get('transactions')!.map((row) => row.amount)).toEqual([400]);
  });

  it('tells how it went once every write has been tried', async () => {
    const { server, store, approve } = await openStore();
    server.fail = (call) => (call === 'insert transactions' ? refusal : null);
    approve();
    await vi.advanceTimersByTimeAsync(60_000);
    server.latency = (call) => (call === 'insert transactions' ? 2_000 : 0);
    const answers: boolean[] = [];

    void store.retryNow().then((synced) => answers.push(synced));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(answers).toEqual([]);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(answers).toEqual([false]);

    server.fail = null;
    void store.retryNow().then((synced) => answers.push(synced));
    await vi.advanceTimersByTimeAsync(5_000);
    expect(answers).toEqual([false, true]);
  });

  it('sends an edit Supabase refused again', async () => {
    const { server, store, approve, held } = await openStore();
    approve();
    await vi.advanceTimersByTimeAsync(5_000);
    server.fail = (call) => (call === 'update transactions' ? refusal : null);
    store.transactions$['payment-1']!.assign({ amount: 400 });
    await vi.advanceTimersByTimeAsync(5_000);
    expect(store.writes$.peek()).toEqual({ waiting: 0, refused: 1 });

    server.fail = null;
    void store.retryNow();
    await vi.advanceTimersByTimeAsync(500);

    expect(server.tables.get('transactions')!.map((row) => row.amount)).toEqual([400]);
    expect(held().payments).toHaveLength(1);
    expect(store.writes$.peek()).toEqual({ waiting: 0, refused: 0 });
  });
});

it('sends a payment stuck on the phone with a JavaScript date as the instant it names, when the app next opens', async () => {
  const { server, launch, approve, held } = await openStore();
  server.fail = (call) => (call === 'insert transactions' ? refusal : null);
  approve('Tue Dec 29 2026 20:17:42 GMT+0800 (Malaysia Time)');
  await vi.advanceTimersByTimeAsync(60_000);
  expect(held()).toEqual({ payments: [], capture: [['pending', null]] });

  server.fail = null;
  const reopened = await launch();
  await vi.advanceTimersByTimeAsync(5_000);

  expect(held()).toEqual({ payments: [['payment-1', '2026-12-29T12:17:42.000Z']], capture: [['approved', 'payment-1']] });
  expect(reopened.writes$.peek()).toEqual({ waiting: 0, refused: 0 });
});
