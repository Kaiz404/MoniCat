import { observe } from '@legendapp/state';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createRowGateway } from '../gateway';
import { memoryPersist } from '../persist';
import { createMoniStore } from '../store';
import { fakeSupabase } from './fake-supabase';

type Row = Record<string, unknown>;

const id = (n: number) => `${String(n).padStart(8, '0')}-0000-4000-8000-000000000000`;
const row = (n: number): Row => ({ id: id(n), user_id: 'user-1', deleted: false, updated_at: '2026-12-01T00:00:00.000Z' });
/** Rows 10, 20, 30, …, so a test can add one between two of them. */
const rows = (count: number) => Array.from({ length: count }, (_, n) => row((n + 1) * 10));

function serverHolding(held: Row[], maxRows = 1000) {
  const { server, supabase } = fakeSupabase();
  server.maxRows = maxRows;
  server.tables.set('transactions', held);
  const change = (after: number, next: (rows: Row[]) => Row[]) =>
    setTimeout(() => server.tables.set('transactions', next(server.tables.get('transactions')!)), after);
  return { server, supabase, change, gateway: createRowGateway(supabase) };
}

async function pulled(pull: ReturnType<ReturnType<typeof createRowGateway>['list']>): Promise<string[]> {
  await vi.runAllTimersAsync();
  const result = await pull;
  if (!result.ok) throw new Error(result.message);
  return result.rows.map((held) => String(held.id));
}

/** Each page's answer, by the offset it starts at, comes back this long after it was asked for. */
const landing = (after: Record<number, number>) => (call: string) => after[Number(call.split(' ')[2]?.split('-')[0])] ?? 0;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the pages after the first', () => {
  it('go out together, six at a time', async () => {
    const { server, gateway } = serverHolding(rows(12_000));
    server.latency = () => 100;
    const pull = gateway.list('transactions');
    const sent = async (at: number) => {
      await vi.advanceTimersByTimeAsync(at);
      return server.calls.length;
    };
    expect([await sent(50), await sent(100), await sent(100), await sent(100)]).toEqual([1, 7, 13, 13]);
    expect(await pulled(pull)).toEqual(rows(12_000).map((held) => held.id));
  });

  it('keep the newer copy of a row two pages share, though the older one is merged last', async () => {
    const { server, gateway } = serverHolding(rows(8), 3);
    const shared = id(50);
    server.latency = landing({ 2: 100, 4: 10 });
    setTimeout(() => {
      server.tables.set('transactions', server.tables.get('transactions')!.map((held) => (held.id === shared ? { ...held, amount: 50, updated_at: '2026-12-02T00:00:00.000Z' } : held)));
    }, 50);
    const pull = gateway.list('transactions');
    await vi.runAllTimersAsync();
    const result = await pull;
    expect(result.ok && result.rows.find((held) => held.id === shared)).toMatchObject({ amount: 50 });
  });

  it('go one at a time after a slow first page, which has no bandwidth to share', async () => {
    const { server, gateway } = serverHolding(rows(4_000));
    server.latency = () => 8_000;
    const pull = gateway.list('transactions');
    await vi.advanceTimersByTimeAsync(12_000);
    expect(server.calls).toHaveLength(2);
    expect(await pulled(pull)).toHaveLength(4_000);
  });

  it('are asked for in the size the server gives, when it caps an answer below the page size', async () => {
    const { server, gateway } = serverHolding(rows(1_000), 400);
    expect(await pulled(gateway.list('transactions'))).toHaveLength(1_000);
    expect(server.calls).toEqual(['list transactions 0-999', 'list transactions 399-798', 'list transactions 798-1197']);
  });

  it('are read to the end one by one when the server sends no count', async () => {
    const { server, gateway } = serverHolding(rows(2_500), 400);
    server.counts = false;
    expect(await pulled(gateway.list('transactions'))).toHaveLength(2_500);
  });

  it('all drop on a wake, and the pull counts as lost', async () => {
    const { server, gateway } = serverHolding(rows(5_000));
    server.latency = landing({ 999: Infinity, 1998: Infinity, 2997: Infinity, 3996: Infinity });
    const wake = new AbortController();
    const pull = gateway.list('transactions', undefined, wake.signal);
    await vi.advanceTimersByTimeAsync(100);
    wake.abort();
    expect(await pull).toMatchObject({ ok: false, retryable: true });
  });

  it('say what the server refused', async () => {
    const { server, gateway } = serverHolding(rows(5_000));
    server.fail = (call) => (call.includes(' 1998-') ? { message: 'permission denied', code: '42501', status: 403 } : null);
    expect(await gateway.list('transactions')).toEqual({ ok: false, message: 'permission denied', retryable: false });
  });
});

describe('a table that changes while its pages are out', () => {
  const ids = (held: Row[]) => held.map((kept) => kept.id);

  it.each([
    ['a row of a page already read', id(50)],
    ['the row two pages meet on', id(19_990)],
  ])('still brings every other row when %s is deleted', async (_, gone) => {
    const { server, change, gateway } = serverHolding(rows(3_500));
    server.latency = landing({ 999: 20, 1998: 60, 2997: 60 });
    change(40, (held) => held.filter((kept) => kept.id !== gone));
    const brought = await pulled(gateway.list('transactions'));
    expect(ids(rows(3_500)).filter((kept) => kept !== gone && !brought.includes(String(kept)))).toEqual([]);
  });

  it('ends when it shrinks below the pages asked for', async () => {
    const { server, change, gateway } = serverHolding(rows(5_000));
    server.latency = landing({ 999: 60, 1998: 60, 2997: 60, 3996: 60 });
    change(40, (held) => held.slice(0, 1_200));
    expect(await pulled(gateway.list('transactions'))).toEqual(ids(rows(1_200)));
  });

  it('still brings every row it held when it grows past the pages the count asked for', async () => {
    const { server, change, gateway } = serverHolding(rows(2_990));
    server.latency = landing({ 999: 60, 1998: 60 });
    change(40, (held) => [...Array.from({ length: 1_500 }, (_, n) => ({ ...row(0), id: `${id(5).slice(0, -4)}${String(n).padStart(4, '0')}` })), ...held]);
    const brought = new Set(await pulled(gateway.list('transactions')));
    expect(ids(rows(2_990)).filter((kept) => !brought.has(String(kept)))).toEqual([]);
  });

  it('never misses a row that was there throughout, whatever comes, goes and lands when', async () => {
    let seed = 1;
    const random = (below: number) => (seed = (seed * 16_807) % 2_147_483_647) % below;
    for (let run = 0; run < 200; run += 1) {
      const start = rows(20 + random(80));
      const { server, change, gateway } = serverHolding(start, 10);
      server.latency = () => random(50);
      const gone = new Set<unknown>();
      for (let n = 0; n < 12; n += 1) {
        const target = random(start.length * 10 + 20);
        change(random(150), (held) => {
          if (target % 10) return held.some((kept) => kept.id === id(target)) ? held : [...held, row(target)];
          gone.add(id(target));
          return held.filter((kept) => kept.id !== id(target));
        });
      }
      const brought = await pulled(gateway.list('transactions'));
      expect(new Set(brought).size, `run ${run}`).toBe(brought.length);
      expect(ids(start).filter((kept) => !gone.has(kept) && !brought.includes(String(kept))), `run ${run}`).toEqual([]);
    }
  });

  it('holds a row another device adds meanwhile, which the change feed brings', async () => {
    const { server, supabase, change } = serverHolding(rows(2_500));
    server.latency = () => 50;
    const store = createMoniStore({ supabase, persist: memoryPersist(), uuid: () => 'generated-id', platform: 'web' });
    store.all.forEach((obs$) => observe(() => obs$.get()));
    const started = store.startSync({ fullReset: true });
    change(75, (held) => {
      for (const handler of server.realtime.get('transactions') ?? []) handler({ eventType: 'INSERT', new: row(5), old: {} });
      return [row(5), ...held];
    });
    await vi.advanceTimersByTimeAsync(1_000);
    await started;
    expect(Object.keys(store.transactions$.peek() ?? {}).sort()).toEqual([id(5), ...ids(rows(2_500))]);
  });
});

describe('a pull of a whole table', () => {
  it('leaves the rows deleted on the server there, and one of the changes brings them', async () => {
    const { gateway } = serverHolding([row(10), { ...row(20), deleted: true }]);
    expect(await pulled(gateway.list('transactions'))).toEqual([id(10)]);
    expect(await pulled(gateway.list('transactions', Date.parse('2026-11-01T00:00:00.000Z')))).toEqual([id(10), id(20)]);
  });
});
