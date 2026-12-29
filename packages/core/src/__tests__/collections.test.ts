import { describe, expect, it } from 'vitest';

import { compareKeys, groupBy, newestFirst } from '../collections';

describe('machine strings in order', () => {
  it('orders the instants a row can hold by time: from Postgres with and without a fraction, and from a device', () => {
    const instants = [
      '2026-10-07T23:59:59.999999+00:00',
      '2026-10-08T08:00:00+00:00',
      '2026-10-08T08:00:00.12+00:00',
      '2026-10-08T08:00:00.123+00:00',
      '2026-10-08T08:00:00.500Z',
      '2026-10-08T08:00:01.000Z',
      '2026-10-08T08:00:02+00:00',
    ];
    expect([...instants].reverse().sort(compareKeys)).toEqual(instants);
    expect(instants.map((each) => Date.parse(each))).toEqual(instants.map((each) => Date.parse(each)).sort((a, b) => a - b));
  });

  it('lists the newest payment first and keeps the order of payments made at one instant', () => {
    const at = (id: string, transactionDate: string) => ({ id, transactionDate });
    const rows = [at('a', '2026-10-08'), at('b', '2026-10-09'), at('c', '2026-10-08'), at('d', '2026-10-10')];
    expect(rows.sort(newestFirst).map((row) => row.id)).toEqual(['d', 'b', 'a', 'c']);
  });
});

it('groups items by key in the order given, leaving out those with none', () => {
  const groups = groupBy(['tea', 'toast', '', 'kopi'], (word) => word[0] ?? null);
  expect([...groups]).toEqual([
    ['t', ['tea', 'toast']],
    ['k', ['kopi']],
  ]);
});
