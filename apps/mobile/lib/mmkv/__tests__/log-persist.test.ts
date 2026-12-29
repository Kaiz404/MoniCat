import { internal, observable, syncState, type Change } from '@legendapp/state';
import { observablePersistMMKV } from '@legendapp/state/persist-plugins/mmkv';
import { synced, type ObservablePersistPlugin } from '@legendapp/state/sync';
import { SYNCED_TABLES } from '@repo/core';
import { applyWrites } from '@repo/data';
import { AppState } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

import { legendPersistPlugin } from '../legend-store';
import { LogPersistPlugin } from '../log-persist';
import { patchRow } from '@/lib/store/helpers';

type Row = Record<string, unknown>;
/** One MMKV file. `writesLeft` is how many more writes land before the process is killed. */
type Disk = { keys: Map<string, string>; writesLeft: number; written: string[]; full: boolean };

const mockDisks = new Map<string, Disk>();
function mockDisk(id: string): Disk {
  const held = mockDisks.get(id) ?? { keys: new Map(), writesLeft: Infinity, written: [], full: false };
  mockDisks.set(id, held);
  return held;
}
const disk = mockDisk;

jest.mock('react-native-mmkv', () => ({
  createMMKV: ({ id }: { id: string }) => {
    const lands = () => (mockDisk(id).writesLeft -= 1) >= 0;
    return {
      getString: (key: string) => mockDisk(id).keys.get(key),
      contains: (key: string) => mockDisk(id).keys.has(key),
      set: (key: string, value: string) => {
        const at = mockDisk(id);
        if (at.full) throw new Error(`Failed to set value for key "${key}"!`);
        if (!lands()) return;
        at.keys.set(key, value);
        at.written.push(value);
      },
      remove: (key: string) => lands() && mockDisk(id).keys.delete(key),
      clearAll: () => lands() && mockDisk(id).keys.clear(),
    };
  },
}));

const stock = (id: string): ObservablePersistPlugin => observablePersistMMKV({ id });
const ours = (id: string) => new LogPersistPlugin(createMMKV({ id }));
/** What the next launch finds in a table; `undefined` when nothing is there. */
const reload = (plugin: ObservablePersistPlugin, table: string) => plugin.getTable(table, undefined as never, {});
const save = (plugin: ObservablePersistPlugin, table: string, changes: Change[]) =>
  // Each plugin keeps the values it is handed, so neither may share them.
  void plugin.set(table, changes.map((change) => ({ ...change, valueAtPath: copy(change.valueAtPath) })), {});
const copy = <T>(value: T): T => (value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T));
const change = (path: string[], valueAtPath: unknown): Change => ({ path, pathTypes: path.map(() => 'object'), valueAtPath, prevAtPath: undefined });

/** Mulberry32, so a failing seed fails again. */
function dice(seed: number) {
  let state = seed;
  const next = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const below = (n: number) => Math.floor(next() * n);
  return { below, pick: <T>(from: readonly T[]) => from[below(from.length)]! };
}
type Dice = ReturnType<typeof dice>;

const row = ({ below, pick }: Dice, id: string): Row => ({
  id,
  amount: `${below(1000)}.50`,
  merchant: pick(['Kopitiam Ali', 'Café “Ünï” 🍜', '', 'a\nb']),
  notes: pick([null, 'x'.repeat(below(200))]),
  // Legend-State's own parse turns this form into a Date, so both plugins must.
  transaction_date: pick(['2026-10-14T04:12:00+00:00', '2026-10-14T04:12:00.000Z']),
  metadata: pick([null, {}, { ai: true, tags: ['a', { b: 1 }] }]),
  deleted: false,
});
const IDS = Array.from({ length: 12 }, (_, i) => `row-${i}`);

function rowTableChanges(roll: Dice): Change[] {
  const one = (): Change => {
    const id = roll.pick(IDS);
    switch (roll.below(8)) {
      case 0:
        return change([], Object.fromEntries(IDS.slice(roll.below(12)).map((each) => [each, row(roll, each)])));
      case 1:
      case 2:
        return change([id], row(roll, id));
      case 3:
        return change([id], undefined);
      case 4:
        return change([id, 'amount'], `${roll.below(99)}.10`);
      case 5:
        return change([id, 'notes'], undefined);
      case 6:
        return change([id, 'metadata', 'ai'], roll.pick([true, null, undefined]));
      default:
        return change([id, 'metadata'], { ai: false });
    }
  };
  return Array.from({ length: 1 + roll.below(3) }, one);
}

function preferenceChanges(roll: Dice): Change[] {
  return [
    roll.pick([
      () => change([], { currency: roll.pick([null, 'MYR']), view_prefs: { period: 'month' } }),
      () => change(['currency'], roll.pick([null, 'EUR', undefined])),
      () => change(['view_prefs', 'period'], roll.pick(['week', 'year'])),
      () => change(['limit'], roll.below(3)),
    ])(),
  ];
}

function listChanges(roll: Dice): Change[] {
  return [roll.pick([() => change([], [roll.below(9), { a: roll.below(9) }]), () => change([], { back: 'to an object' }), () => change([], ['x'])])()];
}

const SHAPES = { transactions: rowTableChanges, profile_preferences: preferenceChanges, list: listChanges };
const TABLES = Object.keys(SHAPES) as (keyof typeof SHAPES)[];

beforeEach(() => mockDisks.clear());

describe('against the stock plugin', () => {
  it.each(Array.from({ length: 60 }, (_, seed) => seed))('loads what it loads after the same saves (seed %i)', (seed) => {
    const roll = dice(seed);
    const launch = () => {
      const plugins = [stock('stock'), ours('ours')] as const;
      // Sync loads a table before it saves to it; the stock plugin would otherwise start the table over.
      for (const table of TABLES) for (const plugin of plugins) reload(plugin, table);
      return plugins;
    };
    let [theirs, own] = launch();
    for (let step = 0; step < 80; step += 1) {
      const table = roll.pick(TABLES);
      const action = roll.below(30);
      if (action === 0) {
        void theirs.deleteTable(table, {});
        own.deleteTable(table);
      } else if (action === 1) {
        own.writeSnapshots();
      } else if (action < 6) {
        [theirs, own] = launch();
      } else {
        const changes = SHAPES[table](roll);
        for (const plugin of [theirs, own]) save(plugin, table, changes);
      }
      for (const each of TABLES) expect(reload(ours('ours'), each)).toStrictEqual(reload(stock('stock'), each));
    }
  });

  it.each(Array.from({ length: 60 }, (_, seed) => seed))('keeps the table before or after a save the app was killed in (seed %i)', (seed) => {
    const roll = dice(seed + 1000);
    const at = disk('ours');
    let before: unknown;
    for (let step = 0; step < 60; step += 1) {
      const own = ours('ours');
      reload(own, 'transactions');
      const theirs = stock('stock');
      reload(theirs, 'transactions');
      at.writesLeft = roll.pick([Infinity, 0, 1, 2, 3, 5]);
      const changes = rowTableChanges(roll);
      save(own, 'transactions', changes);
      if (roll.below(4) === 0) own.writeSnapshots();
      const killed = at.writesLeft < 0;
      at.writesLeft = Infinity;

      save(theirs, 'transactions', changes);
      const after = reload(stock('stock'), 'transactions');
      const found = reload(ours('ours'), 'transactions');
      expect(killed ? [before, after] : [after]).toContainEqual(found);
      // The next save starts from what this one left.
      before = found;
      if (found === undefined) disk('stock').keys.delete('transactions');
      else save(stock('stock'), 'transactions', [change([], found)]);
    }
  });

  const launch = (plugin: ObservablePersistPlugin, initial?: object) => {
    const table$ = observable<Record<string, Row>>(
      synced({
        initial,
        set: () => new Promise(() => {}),
        persist: { name: 'transactions', plugin, retrySync: true },
      }) as never,
    );
    table$.get();
    return table$;
  };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

  it.each(Array.from({ length: 20 }, (_, seed) => seed))('takes the store’s edits to a cached table alike (seed %i)', async (seed) => {
    const traces = [];
    for (const open of [stock, ours]) {
      mockDisks.clear();
      const roll = dice(seed + 2000);
      const trace: unknown[] = [];
      save(stock('phone'), 'transactions', IDS.slice(0, 8).map((id) => change([id], row(roll, id))));
      for (let run = 0; run < 3; run += 1) {
        const table$ = launch(open('phone'));
        await settle();
        if (open === ours) expect((internal.getNode(table$) as { isPlain?: boolean }).isPlain).toBe(true);
        table$.onChange(({ value, changes, getPrevious }) => trace.push(copy([changes, getPrevious(), value])));
        for (let step = 0; step < 12; step += 1) {
          const live = Object.keys(table$.peek()).filter((id) => table$[id]!.peek() && !table$[id]!.peek()!.deleted);
          const id = roll.pick(IDS);
          const kind = roll.below(6);
          if (kind === 0 || live.length < 4) table$[id]!.set(row(roll, id));
          else if (kind === 1) patchRow(table$, roll.pick(live), { amount: `${roll.below(99)}.00`, notes: null });
          else if (kind === 2) table$[roll.pick(live)]!.delete();
          else if (kind === 3) (table$[roll.pick(live)] as unknown as { metadata: { set: (value: unknown) => void } }).metadata.set({ ai: false });
          else
            applyWrites({ tables: { transactions: table$ } } as never, {
              insert: [{ table: 'transactions', row: { ...row(roll, `mirror-${step}`) } }],
              patch: [{ table: 'transactions', id: live[0], patch: { amount: '7.00', metadata: { mirror: step } } }],
              softDelete: [{ table: 'transactions', id: live[1], at: '2026-10-15T00:00:00.000Z' }],
            } as never);
          if (roll.below(2)) await settle();
          trace.push(copy([Object.entries(table$.get()), syncState(table$).peek().getPendingChanges?.()]));
        }
        await settle();
        trace.push(Object.entries(reload(open('phone'), 'transactions') as object), open('phone').getMetadata('transactions', {}));
      }
      traces.push(trace);
    }
    expect(traces[1]).toStrictEqual(traces[0]);
  });

  it('keeps rows, their order and unsent writes as Legend-State loads them', async () => {
    const loaded = [];
    for (const [id, open] of [['stock', stock], ['ours', ours]] as const) {
      const roll = dice(7);
      const table$ = launch(open(id), {});
      await settle();
      // One length, as uuids are: Legend-State drops the unsent write of an id that another one starts.
      const ids = Array.from({ length: 40 }, (_, i) => `new-${i + 10}`);
      for (const each of ids) table$[each]!.set(row(roll, each));
      await settle();
      table$['new-13']!.assign({ amount: '1.00', notes: 'edited' });
      table$['new-14']!.delete();
      await settle();
      table$['new-14']!.set(row(roll, 'new-14'));
      table$['late-1']!.set(row(roll, 'late-1'));
      table$['late-2']!.set(row(roll, 'late-2'));
      await settle();
      const next$ = launch(open(id), {});
      await settle();
      loaded.push({
        rows: Object.entries(next$.peek()),
        unsent: syncState(next$).peek().getPendingChanges?.(),
        metadata: open(id).getMetadata('transactions', {}),
      });
    }
    expect(loaded[0]!.rows).toHaveLength(42);
    expect(Object.keys(loaded[0]!.unsent ?? {})).toHaveLength(42);
    expect(loaded[1]).toStrictEqual(loaded[0]);
  });
});

it('turns back dates, Maps and Sets as Legend-State’s own parse does, whatever holds them', () => {
  const roll = dice(11);
  const value = (depth: number): unknown => {
    const leaf = () =>
      roll.pick([null, true, 0, 1.5, '', 'JAZZ', 'x'.repeat(23) + 'Z', '2026-10-14T04:12:00.000Z', '2026-10-14T04:12:00Z', '2026-10-14T04:12:00+00:00', '2026-10-14T04:12:00.000Z ', new Date(1e12)]);
    if (!depth) return leaf();
    const inner = Array.from({ length: roll.below(4) }, () => value(depth - 1));
    return roll.pick([
      leaf,
      () => inner,
      () => Object.fromEntries(inner.map((each, i) => [`key-${i}`, each])),
      () => new Map(inner.map((each, i) => [`key-${i}`, each])),
      () => new Set(inner),
      () => ({ __LSType: roll.pick(['Map', 'Set', 'Other', null]), value: roll.pick([[], [['a', '2026-10-14T04:12:00.000Z']]]) }),
    ])();
  };
  for (let i = 0; i < 400; i += 1) {
    const rows = { one: value(4), two: value(2) };
    void stock('phone').set('transactions', [change([], rows)], {});
    expect(reload(ours('phone'), 'transactions')).toStrictEqual(reload(stock('phone'), 'transactions'));
    ours('ours').set('transactions', [change([], rows)]);
    expect(reload(ours('ours'), 'transactions')).toStrictEqual(reload(stock('phone'), 'transactions'));
  }
});

describe('an install that has the stock plugin’s tables', () => {
  function installed() {
    const roll = dice(1);
    const theirs = stock('phone');
    save(theirs, 'transactions', IDS.map((id) => change([id], row(roll, id))));
    void theirs.setMetadata('transactions', { lastSync: 5, pending: { 'row-1': { p: null, t: ['object'], v: row(roll, 'row-1') } } }, {});
    return new Map(disk('phone').keys);
  }

  it('is read whole, unsent writes included, with nothing written however often it is read', () => {
    const before = installed();
    for (const plugin of [ours('phone'), ours('phone')]) {
      expect(reload(plugin, 'transactions')).toStrictEqual(reload(stock('phone'), 'transactions'));
      expect(plugin.getMetadata('transactions')).toStrictEqual(stock('phone').getMetadata('transactions', {}));
    }
    expect(disk('phone').keys).toEqual(before);
  });

  it.each([0, 1, 2, 3])('loses no row or unsent write when the app is killed %i writes into its first saves', (writes) => {
    installed();
    const rows = reload(stock('phone'), 'transactions') as Record<string, Row>;
    const unsent = stock('phone').getMetadata('transactions', {});
    const own = ours('phone');
    reload(own, 'transactions');
    disk('phone').writesLeft = writes;
    save(own, 'transactions', [change(['row-2', 'amount'], '2.00')]);
    save(own, 'transactions', [change(['row-3', 'amount'], '3.00')]);
    disk('phone').writesLeft = Infinity;
    const found = reload(ours('phone'), 'transactions') as Record<string, Row>;
    const saved = (id: string, amount: string, landed: boolean) => (landed ? { [id]: { ...rows[id], amount } } : {});
    expect(found).toEqual({ ...rows, ...saved('row-2', '2.00', writes > 0), ...saved('row-3', '3.00', writes > 1) });
    expect(ours('phone').getMetadata('transactions')).toStrictEqual(unsent);
  });
});

describe('an update rolled back to the stock plugin', () => {
  const rows = () => Object.fromEntries(IDS.map((id) => [id, row(dice(2), id)]));

  it('finds every row once the app has been in the background', () => {
    save(legendPersistPlugin, 'transactions', [change([], rows())]);
    save(legendPersistPlugin, 'transactions', [change(['row-1'], undefined)]);
    save(legendPersistPlugin, 'transactions', [change(['new'], { id: 'new' })]);
    expect(reload(stock('legend-store'), 'transactions')).not.toHaveProperty('new');
    for (const [, listener] of jest.mocked(AppState.addEventListener).mock.calls) listener('background');
    const found = reload(stock('legend-store'), 'transactions') as Record<string, Row>;
    expect(Object.keys(found)).toEqual([...IDS.filter((id) => id !== 'row-1'), 'new']);
    expect(found).toStrictEqual(reload(ours('legend-store'), 'transactions'));
  });

  it('leaves its own saves standing, not a log from before the rollback', () => {
    const own = ours('phone');
    save(own, 'transactions', [change([], rows())]);
    save(own, 'transactions', [change(['row-1', 'amount'], 'from the log')]);
    const theirs = stock('phone');
    reload(theirs, 'transactions');
    save(theirs, 'transactions', [change(['row-1', 'amount'], 'from the rollback')]);
    const saved = reload(stock('phone'), 'transactions');

    const again = ours('phone');
    expect(reload(again, 'transactions')).toStrictEqual(saved);
    save(again, 'transactions', [change(['row-2', 'amount'], '2.00')]);
    save(again, 'transactions', [change(['row-3', 'amount'], '3.00')]);
    expect(reload(ours('phone'), 'transactions')).toMatchObject({ 'row-1': { amount: 'from the rollback' }, 'row-2': { amount: '2.00' }, 'row-3': { amount: '3.00' } });
  });
});

it('writes one row to save one row, and ends a log before it holds more than the table', () => {
  const own = ours('phone');
  const at = disk('phone');
  const big = Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`id-${i}`, { ...row(dice(i), `id-${i}`), notes: 'n'.repeat(300) }]));
  save(own, 'transactions', [change([], big)]);
  const table = at.keys.get('transactions')!.length;
  at.written.length = 0;
  for (let i = 0; i < 3000; i += 1) save(own, 'transactions', [change([`id-${i % 2000}`, 'amount'], `${i}.00`)]);
  const snapshots = at.written.filter((value) => value.length >= table / 2);
  const entries = at.written.filter((value) => value.length < table / 2);
  expect(Math.max(...entries.map((entry) => entry.length))).toBeLessThan(700);
  expect(snapshots.length).toBeLessThan(3000 / 300);
  const log = [...at.keys].filter(([key]) => key.startsWith('log:')).reduce((size, [, entry]) => size + entry.length, 0);
  expect(log).toBeLessThanOrEqual(256 * 1024);
  expect(Object.values(reload(ours('phone'), 'transactions') as Record<string, Row>).map(({ amount }) => amount)).toEqual(
    Array.from({ length: 2000 }, (_, i) => `${i < 1000 ? i + 2000 : i}.00`),
  );
});

it('keeps every table, its unsent writes and the store’s flags apart', () => {
  const tables = [...SYNCED_TABLES, 'profile_preferences'];
  const own = ours('phone');
  const flags = createMMKV({ id: 'phone' });
  flags.set('held-account', 'user-1');
  for (const table of tables) {
    flags.set(`landed:${table}`, '1');
    own.setMetadata(table, { lastSync: table.length, pending: { same: { v: table } } });
    for (const amount of ['1', '2', '3']) save(own, table, [change(['same'], { table, amount })]);
    save(own, table, [change(['other'], { table })]);
  }
  own.deleteTable('debts');
  own.deleteMetadata('transactions');
  const next = ours('phone');
  for (const table of tables) {
    expect(reload(next, table)).toEqual(table === 'debts' ? undefined : { same: { table, amount: '3' }, other: { table } });
    expect(next.getMetadata(table)).toEqual(table === 'transactions' ? {} : { lastSync: table.length, pending: { same: { v: table } } });
    expect(flags.getString(`landed:${table}`)).toBe('1');
  }
  expect(flags.getString('held-account')).toBe('user-1');
});

it('starts the next account from nothing after a sign-out clears the file', () => {
  const own = ours('phone');
  save(own, 'transactions', [change([], { mine: { id: 'mine' } })]);
  save(own, 'transactions', [change(['also-mine'], { id: 'also-mine' })]);
  own.deleteTable('transactions');
  own.deleteMetadata('transactions');
  createMMKV({ id: 'phone' }).clearAll();
  save(own, 'transactions', [change(['theirs'], { id: 'theirs' })]);
  save(own, 'transactions', [change(['theirs-2'], { id: 'theirs-2' })]);
  expect(reload(ours('phone'), 'transactions')).toEqual({ theirs: { id: 'theirs' }, 'theirs-2': { id: 'theirs-2' } });
});

it('holds a save the phone had no room for until the next one that lands', () => {
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
  const own = ours('phone');
  save(own, 'transactions', [change([], Object.fromEntries(IDS.map((id) => [id, row(dice(3), id)])))]);
  disk('phone').full = true;
  save(own, 'transactions', [change(['row-1', 'amount'], '1.00')]);
  save(own, 'transactions', [change([], { only: { id: 'only' } })]);
  expect(Object.keys(reload(ours('phone'), 'transactions') as object)).toEqual(IDS);
  disk('phone').full = false;
  save(own, 'transactions', [change(['late'], { id: 'late' })]);
  expect(reload(ours('phone'), 'transactions')).toEqual({ only: { id: 'only' }, late: { id: 'late' } });
  expect(quiet).toHaveBeenCalled();
  quiet.mockRestore();
});

it('writes a save the phone had no room for when the app leaves the screen, though no log is waiting', () => {
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
  const own = ours('phone');
  disk('phone').full = true;
  save(own, 'wallets', [change(['w1'], { id: 'w1' })]);
  disk('phone').full = false;
  own.writeSnapshots();
  expect(reload(ours('phone'), 'wallets')).toEqual({ w1: { id: 'w1' } });
  quiet.mockRestore();
});

it('says when stored rows are unreadable or a save did not land, and not otherwise', () => {
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
  const lost = jest.fn();
  const own = ours('phone');
  own.onLoss = lost;
  save(own, 'wallets', [change([], { w1: { id: 'w1', name: 'x'.repeat(200) } })]);
  save(own, 'wallets', [change(['w2'], { id: 'w2' })]);
  expect(lost).not.toHaveBeenCalled();

  disk('phone').full = true;
  save(own, 'wallets', [change(['w3'], { id: 'w3' })]);
  expect(lost).toHaveBeenCalled();
  disk('phone').full = false;

  lost.mockClear();
  const { keys } = disk('phone');
  keys.set('wallets', keys.get('wallets')!.slice(0, -5));
  const next = ours('phone');
  next.onLoss = lost;
  reload(next, 'wallets');
  expect(lost).toHaveBeenCalled();
  quiet.mockRestore();
});

it('starts a table over when its snapshot is unreadable, as the stock plugin does', () => {
  const quiet = jest.spyOn(console, 'error').mockImplementation(() => {});
  const own = ours('phone');
  save(own, 'transactions', [change([], Object.fromEntries(IDS.map((id) => [id, row(dice(4), id)])))]);
  save(own, 'transactions', [change(['row-1', 'amount'], '1.00')]);
  const { keys } = disk('phone');
  keys.set('transactions', keys.get('transactions')!.slice(0, -5));
  const next = ours('phone');
  expect(reload(next, 'transactions')).toBeUndefined();
  save(next, 'transactions', [change(['new'], { id: 'new' })]);
  expect(reload(ours('phone'), 'transactions')).toEqual({ new: { id: 'new' } });
  quiet.mockRestore();
});
